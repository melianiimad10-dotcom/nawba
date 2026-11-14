import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash, hashSync } from 'bcryptjs';
import { createHash } from 'node:crypto';
import { lockAccount } from '../common/auth/account-target';
import type {
  AuthenticatedUser,
  ChangePasswordInput,
  ConfirmPasswordResetInput,
  LoginInput,
} from '@workforce/shared';
import type { AuthUser, JwtPayload } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const DUMMY_PASSWORD_HASH = hashSync(
  'workforce-os-invalid-password',
  12,
);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(input: LoginInput): Promise<{
    accessToken: string;
    user: {
      id: string;
      email: string;
      fullName: string;
      organizationId: string;
      branchId?: string;
      employeeId?: string;
      roles: string[];
    };
  }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
      include: { userRoles: { include: { role: true } } },
    });

    if (!user) {
      // Keep unknown-account timing close to a real bcrypt comparison.
      await compare(input.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'active') {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await compare(input.password, user.passwordHash);

    if (!passwordValid) {
      const failedLoginAttempts =
        (user.failedLoginAttempts ?? 0) + 1;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts,
          ...(failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
            ? {
                lockedUntil: new Date(
                  Date.now() + LOCKOUT_MINUTES * 60 * 1000,
                ),
              }
            : {}),
        },
      });

      throw new UnauthorizedException('Invalid credentials');
    }

    const roles = this.rolesForUser(user);
    if (roles.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const payload: JwtPayload = {
      sub: user.id,
      organizationId: user.organizationId,
      branchId: user.branchId ?? undefined,
      employeeId: user.employeeId ?? undefined,
      roles,
      tokenVersion: user.tokenVersion,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        organizationId: user.organizationId,
        branchId: user.branchId ?? undefined,
        employeeId: user.employeeId ?? undefined,
        roles,
      },
    };
  }

  async me(user: AuthUser): Promise<AuthenticatedUser> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.userId },
      include: {
        userRoles: { include: { role: true } },
        organization: { select: { timezone: true } },
      },
    });

    if (!dbUser || dbUser.status !== 'active') {
      throw new UnauthorizedException('Invalid session');
    }

    const roles = this.rolesForUser(dbUser);
    if (roles.length === 0) {
      throw new UnauthorizedException('Invalid session');
    }

    return {
      id: dbUser.id,
      email: dbUser.email,
      fullName: dbUser.fullName,
      organizationId: dbUser.organizationId,
      branchId: dbUser.branchId ?? undefined,
      employeeId: dbUser.employeeId ?? undefined,
      roles,
      timezone: dbUser.organization.timezone,
    };
  }

  async logout(user: AuthUser): Promise<{ ok: true }> {
    await this.prisma.user.update({
      where: { id: user.userId },
      data: { tokenVersion: { increment: 1 } },
    });

    return { ok: true };
  }

  async changePassword(
    user: AuthUser,
    input: ChangePasswordInput,
  ): Promise<{ ok: true }> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { id: true, status: true, passwordHash: true },
    });

    if (!dbUser || dbUser.status !== 'active') {
      throw new UnauthorizedException('Invalid session');
    }

    const currentPasswordValid = await compare(
      input.currentPassword,
      dbUser.passwordHash,
    );

    if (!currentPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await hash(input.newPassword, 12);

    await this.prisma.user.update({
      where: { id: dbUser.id },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    return { ok: true };
  }

  async confirmPasswordReset(
    input: ConfirmPasswordResetInput,
  ): Promise<{ ok: true }> {
    const tokenHash = createHash('sha256')
      .update(input.token)
      .digest('hex');
    const token = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, status: true } } },
    });

    if (
      !token ||
      token.usedAt ||
      token.expiresAt.getTime() <= Date.now() ||
      token.user.status !== 'active'
    ) {
      throw new BadRequestException(
        'Invalid or expired password reset token',
      );
    }

    const passwordHash = await hash(input.newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await lockAccount(tx, token.userId);
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: now },
          user: { status: 'active' },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Invalid or expired password reset token');
      }
      await tx.user.update({
        where: { id: token.userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

    });

    return { ok: true };
  }

  private rolesForUser(user: {
    organizationId: string;
    userRoles: Array<{
      organizationId: string;
      role: { name: string; organizationId: string | null };
    }>;
  }): string[] {
    return user.userRoles
      .filter(
        (userRole) => userRole.organizationId === user.organizationId,
      )
      .filter((userRole) => {
        const roleOrganizationId = userRole.role.organizationId;
        return (
          roleOrganizationId === null ||
          roleOrganizationId === user.organizationId
        );
      })
      .map((userRole) => userRole.role.name);
  }
}
