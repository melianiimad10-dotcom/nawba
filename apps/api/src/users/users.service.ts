import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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
} from '@nawba/shared';
import { assertOrganizationAccess } from '../common/auth/access';
import { requireAccountTarget } from '../common/auth/account-target';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { recordAccountChange } from './account-audit';
import {
  buildUserWhere,
  ensureEmployeeUnlinked,
  resolveTargetOrganization,
  resolveUserRoles,
  toUserListItem,
  USER_SELECT,
  validateUserBranch,
  validateUserEmployee,
} from './users.helpers';

/** Manages user accounts, role assignments, status changes, and password reset tokens. */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns a paginated list of user accounts within the caller's organization. */
  async findAll(
    query: ListUsersQuery,
    user: AuthUser,
  ): Promise<UserListResponse> {
    const organizationId = resolveTargetOrganization(
      user,
      query.organizationId,
    );
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = buildUserWhere(organizationId, query);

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
      items: items.map(toUserListItem),
      total,
      page,
      pageSize,
    };
  }

  /** Loads a single user account by id after verifying organization access. */
  async findOne(id: string, user: AuthUser): Promise<UserListItem> {
    const found = await this.prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });
    if (!found) {
      throw new NotFoundException('User not found');
    }
    assertOrganizationAccess(user, found.organizationId);
    return toUserListItem(found);
  }

  /** Creates a new user account, optional employee link, and role assignments. */
  async create(
    input: CreateUserInput,
    user: AuthUser,
  ): Promise<CreateUserResponse> {
    const organizationId = resolveTargetOrganization(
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

    const branchId = await this.resolveCreateBranch(input, organizationId);
    const roles = await resolveUserRoles(
      this.prisma,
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
      await recordAccountChange(tx, user, {
        organizationId: organizationId,
        targetId: newUser.id,
        action: 'account.created',
        after: { roles: input.roleNames },
      });
      return newUser;
    });

    return {
      user: await this.findOne(created.id, user),
      ...(temporaryPassword ? { temporaryPassword } : {}),
    };
  }

  /** Updates user name, branch scope, and employee linkage. */
  async update(
    id: string,
    input: UpdateUserInput,
    user: AuthUser,
  ): Promise<UserListItem> {
    return this.prisma.$transaction(async (tx) => {
      const target = await requireAccountTarget(tx, id, user);
      let branchId = input.branchId;
      if (input.employeeId) {
        const employee = await validateUserEmployee(
          tx,
          input.employeeId,
          target.organizationId,
        );
        await ensureEmployeeUnlinked(tx, input.employeeId, id);
        if (branchId != null && branchId !== employee.branchId) {
          throw new BadRequestException(
            'Employee does not belong to the selected branch',
          );
        }
        branchId = employee.branchId;
      }
      if (branchId === null && (input.employeeId ?? target.employeeId)) {
        throw new BadRequestException(
          'Unlink the employee before clearing the branch',
        );
      }
      if (branchId) {
        await validateUserBranch(tx, branchId, target.organizationId);
      }
      const updated = await tx.user.update({
        where: { id },
        data: {
          fullName: input.fullName,
          branchId,
          employeeId: input.employeeId,
        },
        select: USER_SELECT,
      });
      await recordAccountChange(tx, user, {
        organizationId: target.organizationId,
        targetId: id,
        action: 'account.updated',
        after: {
          branchId: updated.branchId,
          employeeId: updated.employeeId,
        },
      });
      return toUserListItem(updated);
    });
  }

  /** Activates or deactivates a user account and invalidates tokens when deactivated. */
  async setStatus(
    id: string,
    status: 'active' | 'inactive',
    user: AuthUser,
  ): Promise<UserListItem> {
    return this.prisma.$transaction(async (tx) => {
      const target = await requireAccountTarget(tx, id, user);
      if (id === user.userId && status === 'inactive') {
        throw new BadRequestException(
          'You cannot deactivate your own account',
        );
      }
      const updated = await tx.user.update({
        where: { id },
        data:
          status === 'inactive'
            ? { status, tokenVersion: { increment: 1 } }
            : { status, failedLoginAttempts: 0, lockedUntil: null },
        select: USER_SELECT,
      });
      await recordAccountChange(tx, user, {
        organizationId: target.organizationId,
        targetId: id,
        action: 'account.status_changed',
        after: { status },
      });
      return toUserListItem(updated);
    });
  }

  /** Replaces the role set assigned to a target user account. */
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
      const roles = await resolveUserRoles(
        tx,
        input.roleNames,
        target.organizationId,
        user,
      );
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
      await recordAccountChange(tx, user, {
        organizationId: target.organizationId,
        targetId: id,
        action: 'account.roles_changed',
        after: { roles: input.roleNames },
      });
    });

    return this.findOne(id, user);
  }

  /** Issues a one-hour single-use password reset token for a managed account. */
  async createPasswordResetToken(
    id: string,
    user: AuthUser,
  ): Promise<PasswordResetTokenResponse> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      const target = await requireAccountTarget(tx, id, user);
      await tx.passwordResetToken.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.passwordResetToken.create({
        data: { userId: id, tokenHash, expiresAt },
      });
      await recordAccountChange(tx, user, {
        organizationId: target.organizationId,
        targetId: id,
        action: 'account.password_reset_issued',
      });
      // The person learns it, whoever asked for the reset.
      await tx.notification.create({
        data: {
          organizationId: target.organizationId,
          userId: id,
          kind: 'account.password_reset_issued',
        },
      });
    });

    return { token, expiresAt: expiresAt.toISOString() };
  }

  private async resolveCreateBranch(
    input: CreateUserInput,
    organizationId: string,
  ): Promise<string | undefined> {
    let branchId = input.branchId;
    if (branchId) {
      await validateUserBranch(this.prisma, branchId, organizationId);
    }
    if (input.employeeId) {
      const employee = await validateUserEmployee(
        this.prisma,
        input.employeeId,
        organizationId,
      );
      await ensureEmployeeUnlinked(this.prisma, input.employeeId);
      if (branchId && branchId !== employee.branchId) {
        throw new BadRequestException(
          'Employee does not belong to the selected branch',
        );
      }
      branchId = employee.branchId;
    }
    return branchId;
  }
}
