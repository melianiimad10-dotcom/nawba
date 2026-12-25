import { auditActor } from '../audit/audit.service';
import { assertActiveAccount } from '../common/auth/active-account';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash, hashSync } from 'bcryptjs';
import { createHash, randomUUID } from 'node:crypto';
import { lockAccount } from '../common/auth/account-target';
import { MFA_INVALID, MFA_REQUIRED } from '@nawba/shared';
import type {
  AccountIdentity,
  AuthenticatedUser,
  ChangePasswordInput,
  ConfirmPasswordResetInput,
  LoginInput,
} from '@nawba/shared';
import type { AuthUser, JwtPayload } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { deviceName } from './device-name';
import { LoginAttemptsService } from './login-attempts.service';
import { MfaService } from './mfa.service';

const DUMMY_PASSWORD_HASH = hashSync(
  'nawba-invalid-password',
  12,
);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mfa: MfaService,
    private readonly attempts: LoginAttemptsService,
  ) {}

  /** Authenticates credentials, enforces account lockout, and issues a JWT session. */
  async login(input: LoginInput, userAgent?: string): Promise<{
    accessToken: string;
    user: AccountIdentity;
  }> {
    const user = await this.verifyCredentials(input);
    const roles = this.rolesForUser(user);
    if (roles.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }
    await this.verifySecondFactor(user, input.code);

    await this.attempts.succeed(user.id);

    const sessionId = randomUUID();
    const payload: JwtPayload = {
      sub: user.id,
      organizationId: user.organizationId,
      branchId: user.branchId ?? undefined,
      employeeId: user.employeeId ?? undefined,
      roles,
      tokenVersion: user.tokenVersion,
      sid: sessionId,
    };
    const accessToken = await this.jwtService.signAsync(payload);
    await this.recordSession(sessionId, user.id, accessToken, userAgent);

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

  private async verifySecondFactor(
    user: Awaited<ReturnType<AuthService['verifyCredentials']>>,
    code: string | undefined,
  ): Promise<void> {
    if (!user.mfaEnabledAt) return;
    if (!code) {
      // The password was right: asking for the code is not a failure.
      await this.attempts.release(user.id);
      throw new UnauthorizedException(MFA_REQUIRED);
    }
    if (!(await this.mfa.consume(user, code))) {
      throw new UnauthorizedException(MFA_INVALID);
    }
  }

  /** One row per signed-in device, valid as long as its token. */
  private async recordSession(
    id: string,
    userId: string,
    accessToken: string,
    userAgent: string | undefined,
  ): Promise<void> {
    const { exp } = this.jwtService.decode<{ exp: number }>(accessToken);
    await this.prisma.$transaction([
      this.prisma.userSession.deleteMany({
        where: { userId, expiresAt: { lt: new Date() } },
      }),
      this.prisma.userSession.create({
        data: {
          id,
          userId,
          device: deviceName(userAgent),
          expiresAt: new Date(exp * 1000),
        },
      }),
    ]);
  }

  /** Uses one attempt. The caller clears or releases it when all is right. */
  private async verifyCredentials(input: LoginInput) {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
      include: { userRoles: { include: { role: true } } },
    });
    if (!user || user.status !== 'active' || !(await this.attempts.reserve(user.id))) {
      // Same work and answer for an unknown, inactive or locked account.
      await compare(input.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!(await compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }

  async me(user: AuthUser): Promise<AuthenticatedUser> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.userId },
      include: {
        userRoles: { include: { role: true } },
        organization: { select: { timezone: true, kind: true } },
      },
    });

    assertActiveAccount(dbUser);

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
      organizationKind: dbUser.organization.kind,
    };
  }

  /** Signs out this device only. Older tokens name no device: revoke them all. */
  async logout(user: AuthUser): Promise<{ ok: true }> {
    if (user.sessionId) {
      await this.prisma.userSession.updateMany({
        where: { id: user.sessionId, userId: user.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return { ok: true };
    }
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

    assertActiveAccount(dbUser);

    if (!(await this.attempts.reserve(dbUser.id))) {
      throw new BadRequestException('Too many attempts. Try again later.');
    }
    const currentPasswordValid = await compare(
      input.currentPassword,
      dbUser.passwordHash,
    );

    if (!currentPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await hash(input.newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await lockAccount(tx, dbUser.id);
      // Conditional on the password that was checked, in case it just changed.
      const changed = await tx.user.updateMany({
        where: { id: dbUser.id, passwordHash: dbUser.passwordHash },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Current password is incorrect');
      }
      await tx.passwordResetToken.updateMany({
        where: { userId: dbUser.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await this.revokeSessions(tx, dbUser.id);
      await tx.auditLog.create({
        data: {
          organizationId: user.organizationId,
          branchId: user.branchId,
          ...auditActor(user),
          action: 'account.password_changed',
          entityType: 'user',
          entityId: dbUser.id,
        },
      });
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
      await this.revokeSessions(tx, token.userId);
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

  private async revokeSessions(
    db: Pick<PrismaService, 'userSession'>,
    userId: string,
  ): Promise<void> {
    await db.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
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
