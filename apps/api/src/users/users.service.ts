import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import type {
  CreateUserInput,
  CreateUserResponse,
  ListUsersQuery,
  PasswordResetTokenResponse,
  UpdateUserInput,
  UpdateUserRolesInput,
  UserListItem,
  UserListResponse,
} from '@workforce/shared';
import { assertOrganizationAccess, resolveAccessScope } from '../common/auth/access';
import { requireAccountTarget } from '../common/auth/account-target';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

const USER_SELECT = {
  id: true,
  organizationId: true,
  email: true,
  fullName: true,
  status: true,
  branchId: true,
  employeeId: true,
  lastLoginAt: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
  employee: {
    select: { id: true, fullName: true, employeeNumber: true },
  },
  userRoles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

type UserRecord = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: ListUsersQuery,
    user: AuthUser,
  ): Promise<UserListResponse> {
    const organizationId = this.organizationFor(
      user,
      query.organizationId,
    );
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.UserWhereInput = {
      organizationId,
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              {
                email: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                fullName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { fullName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toListItem(item)),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string, user: AuthUser): Promise<UserListItem> {
    const found = await this.prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });

    if (!found) {
      throw new NotFoundException('User not found');
    }

    assertOrganizationAccess(user, found.organizationId);
    return this.toListItem(found);
  }

  async create(
    input: CreateUserInput,
    user: AuthUser,
  ): Promise<CreateUserResponse> {
    const organizationId = this.organizationFor(
      user,
      input.organizationId,
    );
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Email already exists');
    }

    let branchId = input.branchId;

    if (branchId) {
      await this.validateBranch(branchId, organizationId);
    }

    if (input.employeeId) {
      const employee = await this.validateEmployee(
        input.employeeId,
        organizationId,
      );
      await this.ensureEmployeeUnlinked(input.employeeId);

      if (branchId && branchId !== employee.branchId) {
        throw new BadRequestException(
          'Employee does not belong to the selected branch',
        );
      }

      branchId = employee.branchId;
    }

    const roles = await this.resolveRoles(
      input.roleNames,
      organizationId,
      user,
    );
    const temporaryPassword = input.password
      ? undefined
      : randomBytes(12).toString('base64url');
    const passwordHash = await hash(
      input.password ?? (temporaryPassword as string),
      12,
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          organizationId,
          branchId: branchId ?? null,
          employeeId: input.employeeId ?? null,
          email,
          passwordHash,
          fullName: input.fullName,
          status: 'active',
          passwordChangedAt: new Date(),
        },
        select: { id: true },
      });

      await tx.userRole.createMany({
        data: roles.map((role) => ({
          userId: newUser.id,
          roleId: role.id,
          organizationId,
        })),
      });

      return newUser;
    });

    return {
      user: await this.findOne(created.id, user),
      ...(temporaryPassword ? { temporaryPassword } : {}),
    };
  }

  async update(
    id: string,
    input: UpdateUserInput,
    user: AuthUser,
  ): Promise<UserListItem> {
    return this.prisma.$transaction(async (tx) => {
      const target = await requireAccountTarget(tx, id, user);
      let branchId = input.branchId;
      if (input.employeeId) {
        const employee = await this.validateEmployee(input.employeeId, target.organizationId, tx);
        await this.ensureEmployeeUnlinked(input.employeeId, id, tx);
        if (branchId != null && branchId !== employee.branchId) {
          throw new BadRequestException('Employee does not belong to the selected branch');
        }
        branchId = employee.branchId;
      }
      if (branchId === null && (input.employeeId ?? target.employeeId)) {
        throw new BadRequestException('Unlink the employee before clearing the branch');
      }
      if (branchId) await this.validateBranch(branchId, target.organizationId, tx);

      const updated = await tx.user.update({
        where: { id },
        data: { fullName: input.fullName, branchId, employeeId: input.employeeId },
        select: USER_SELECT,
      });
      return this.toListItem(updated);
    });
  }

  async setStatus(
    id: string,
    status: 'active' | 'inactive',
    user: AuthUser,
  ): Promise<UserListItem> {
    return this.prisma.$transaction(async (tx) => {
      await requireAccountTarget(tx, id, user);
      if (id === user.userId && status === 'inactive') {
        throw new BadRequestException('You cannot deactivate your own account');
      }
      const updated = await tx.user.update({
        where: { id },
        data: status === 'inactive'
          ? { status, tokenVersion: { increment: 1 } }
          : { status, failedLoginAttempts: 0, lockedUntil: null },
        select: USER_SELECT,
      });
      return this.toListItem(updated);
    });
  }

  async replaceRoles(
    id: string,
    input: UpdateUserRolesInput,
    user: AuthUser,
  ): Promise<UserListItem> {
    await this.prisma.$transaction(async (tx) => {
      const target = await requireAccountTarget(tx, id, user);
      if (id === user.userId) {
        throw new BadRequestException('You cannot change your own roles');
      }
      const roles = await this.resolveRoles(input.roleNames, target.organizationId, user, tx);
      if (!target.isSuperAdmin && input.roleNames.includes('super_admin')) {
        await tx.passwordResetToken.updateMany({
          where: { userId: id, usedAt: null },
          data: { usedAt: new Date() },
        });
      }
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({
        data: roles.map((role) => ({
          userId: id,
          roleId: role.id,
          organizationId: target.organizationId,
        })),
      });
    });

    return this.findOne(id, user);
  }

  async createPasswordResetToken(
    id: string,
    user: AuthUser,
  ): Promise<PasswordResetTokenResponse> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await requireAccountTarget(tx, id, user);
      await tx.passwordResetToken.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.passwordResetToken.create({
        data: { userId: id, tokenHash, expiresAt },
      });
    });

    return { token, expiresAt: expiresAt.toISOString() };
  }

  private organizationFor(
    user: AuthUser,
    requestedOrganizationId?: string,
  ): string {
    const scope = resolveAccessScope(user);

    if (scope === 'global') {
      return requestedOrganizationId ?? user.organizationId;
    }

    if (
      requestedOrganizationId &&
      requestedOrganizationId !== user.organizationId
    ) {
      throw new ForbiddenException('Organization access denied');
    }

    return user.organizationId;
  }

  private async resolveRoles(
    roleNames: string[],
    organizationId: string,
    user: AuthUser,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Array<{ id: string; name: string }>> {
    const uniqueNames = [...new Set(roleNames)];

    if (
      uniqueNames.includes('super_admin') &&
      resolveAccessScope(user) !== 'global'
    ) {
      throw new ForbiddenException(
        'Only a super administrator can assign super_admin',
      );
    }

    const roles = await db.role.findMany({
      where: {
        organizationId,
        name: { in: uniqueNames },
      },
      select: { id: true, name: true },
    });

    if (roles.length !== uniqueNames.length) {
      throw new BadRequestException('Invalid role assignment');
    }

    return roles;
  }

  private async validateBranch(
    branchId: string,
    organizationId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const branch = await db.branch.findUnique({
      where: { id: branchId },
      select: { id: true, organizationId: true },
    });

    if (!branch || branch.organizationId !== organizationId) {
      throw new NotFoundException('Branch not found');
    }
  }

  private async validateEmployee(
    employeeId: string,
    organizationId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<{ id: string; branchId: string }> {
    const employee = await db.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, organizationId: true, branchId: true },
    });

    if (!employee || employee.organizationId !== organizationId) {
      throw new NotFoundException('Employee not found');
    }

    return employee;
  }

  private async ensureEmployeeUnlinked(
    employeeId: string,
    exceptUserId?: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const linked = await db.user.findUnique({
      where: { employeeId },
      select: { id: true },
    });

    if (linked && linked.id !== exceptUserId) {
      throw new ConflictException(
        'Employee is already linked to an account',
      );
    }
  }

  private toListItem(user: UserRecord): UserListItem {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      branchId: user.branchId,
      employeeId: user.employeeId,
      branch: user.branch,
      employee: user.employee,
      roles: user.userRoles.map((userRole) => userRole.role.name),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
