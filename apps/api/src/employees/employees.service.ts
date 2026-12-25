import { readableEmployee, requireBranchInOrganization } from '../common/auth/organization-records';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateEmployeeInput,
  EmployeeListResponse,
  ListEmployeesQuery,
  SetEmployeeStatusInput,
  TransferEmployeeInput,
  UpdateEmployeeInput,
} from '@nawba/shared';
import { AuditService, auditActor, auditScope } from '../audit/audit.service';
import { requireAccountTarget } from '../common/auth/account-target';
import {
  assertBranchAccess,
  canAccessAllBranches,
  canViewEmployeeDirectory,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import {
  FileViewRecorder,
  type OpenedFile,
} from '../file-views/file-view-recorder.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildEmployeeWhere,
  EMPLOYEE_LIST_SELECT,
  requireDepartmentInBranch,
  requireManagedEmployee,
  resolveDirectoryBranchScope,
} from './employees.helpers';

type EmployeeRef = { id: string; organizationId: string };

function profileOf({ id, organizationId }: EmployeeRef): OpenedFile {
  return { organizationId, employeeId: id, section: 'profile' };
}

/** Manages employee directory queries, onboarding, transfers, and status changes. */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly fileViews: FileViewRecorder,
  ) {}

  /** Creates an employee in an authorized branch and records an audit entry. */
  async create(input: CreateEmployeeInput, user: AuthUser) {
    await requireBranchInOrganization(
      this.prisma,
      input.branchId,
      input.organizationId,
    );
    if (input.departmentId) {
      await requireDepartmentInBranch(
        this.prisma,
        input.departmentId,
        input.organizationId,
        input.branchId,
      );
    }
    assertBranchAccess(user, input.organizationId, input.branchId);

    const employee = await this.prisma.employee.create({
      data: { ...input, startDate: new Date(input.startDate) },
    });

    await this.audit.record({
      ...auditScope(user, employee.organizationId, employee.branchId),
      action: 'employee.created',
      entityType: 'employee',
      entityId: employee.id,
      after: {
        employeeNumber: employee.employeeNumber,
        fullName: employee.fullName,
        branchId: employee.branchId,
      },
    });
    return employee;
  }

  /** Updates mutable profile attributes of an existing employee. */
  async update(id: string, input: UpdateEmployeeInput, user: AuthUser) {
    const employee = await requireManagedEmployee(this.prisma, id, user);
    const data: Prisma.EmployeeUncheckedUpdateInput = {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle } : {}),
      ...(input.employmentType !== undefined
        ? { employmentType: input.employmentType }
        : {}),
      ...(input.startDate !== undefined
        ? { startDate: new Date(`${input.startDate}T00:00:00.000Z`) }
        : {}),
    };

    // The answer contains the whole profile: it counts as an opening.
    await this.recordProfile(employee, user);
    const updated = await this.prisma.employee.update({ where: { id }, data });
    await this.audit.record({
      ...auditScope(user, employee.organizationId, employee.branchId),
      action: 'employee.updated',
      entityType: 'employee',
      entityId: employee.id,
      before: {
        fullName: employee.fullName,
        email: employee.email,
        phone: employee.phone,
        jobTitle: employee.jobTitle,
        employmentType: employee.employmentType,
      },
      after: {
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone,
        jobTitle: updated.jobTitle,
        employmentType: updated.employmentType,
      },
    });
    return updated;
  }

  /** Transfers an employee to another branch or department within the organization. */
  async transfer(id: string, input: TransferEmployeeInput, user: AuthUser) {
    const employee = await requireManagedEmployee(this.prisma, id, user);
    if (
      !canAccessAllBranches(user) &&
      (!user.branchId ||
        user.branchId !== employee.branchId ||
        input.branchId !== user.branchId)
    ) {
      throw new ForbiddenException(
        'Branch managers cannot transfer employees outside their branch',
      );
    }

    const targetBranch = await requireBranchInOrganization(
      this.prisma,
      input.branchId,
      employee.organizationId,
    );
    const departmentId =
      input.departmentId === undefined
        ? targetBranch.id === employee.branchId
          ? employee.departmentId
          : null
        : input.departmentId;

    if (departmentId) {
      await requireDepartmentInBranch(
        this.prisma,
        departmentId,
        employee.organizationId,
        targetBranch.id,
      );
    }

    await this.recordProfile(employee, user);
    const updated = await this.prisma.employee.update({
      where: { id },
      data: { branchId: targetBranch.id, departmentId },
    });
    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: targetBranch.id,
      ...auditActor(user),
      action: 'employee.transferred',
      entityType: 'employee',
      entityId: employee.id,
      before: {
        branchId: employee.branchId,
        departmentId: employee.departmentId,
      },
      after: {
        branchId: updated.branchId,
        departmentId: updated.departmentId,
      },
    });
    return updated;
  }

  /** Updates employee status and revokes linked user sessions when deactivated. */
  async setStatus(id: string, input: SetEmployeeStatusInput, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "employees" WHERE id = ${id}::uuid FOR UPDATE`;
      const employee = await requireManagedEmployee(tx, id, user);

      if (input.status !== 'active') {
        const linked = await tx.user.findUnique({
          where: { employeeId: id },
          select: { id: true },
        });
        if (linked) {
          const account = await requireAccountTarget(tx, linked.id, user);
          if (account.employeeId !== id) {
            throw new ConflictException(
              'Employee account link changed. Retry the status change.',
            );
          }
          await tx.user.update({
            where: { id: account.id },
            data: { status: 'inactive', tokenVersion: { increment: 1 } },
          });
        }
      }

      await this.fileViews.recordWithin(tx, profileOf(employee), user);
      const updated = await tx.employee.update({
        where: { id },
        data: { status: input.status },
      });
      await tx.auditLog.create({
        data: {
          ...auditScope(user, employee.organizationId, employee.branchId),
          action: 'employee.status.changed',
          entityType: 'employee',
          entityId: employee.id,
          reason: input.reason,
          before: { status: employee.status },
          after: { status: updated.status },
        },
      });
      return updated;
    });
  }

  /** Returns a paginated directory of employees within the caller's branch scope. */
  async findAll(
    query: ListEmployeesQuery,
    user: AuthUser,
  ): Promise<EmployeeListResponse> {
    if (!canViewEmployeeDirectory(user)) {
      throw new ForbiddenException('Employee directory access denied');
    }

    const scopeBranchId = await resolveDirectoryBranchScope(
      this.prisma,
      query.branchId,
      user,
    );
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const where = buildEmployeeWhere(user.organizationId, scopeBranchId, query);

    const [items, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        select: EMPLOYEE_LIST_SELECT,
        orderBy: { fullName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.employee.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  /** Returns detailed profile information for a single authorized employee. */
  async findOne(id: string, user: AuthUser) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: {
        ...EMPLOYEE_LIST_SELECT,
        organizationId: true,
        branchId: true,
        departmentId: true,
        startDate: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const readable = readableEmployee(user, employee);
    await this.recordProfile(readable, user);
    return readable;
  }

  private recordProfile(employee: EmployeeRef, user: AuthUser) {
    return this.fileViews.record(profileOf(employee), user);
  }
}
