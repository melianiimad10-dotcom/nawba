import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateEmployeeInput,
  EmployeeListResponse,
  ListEmployeesQuery,
  SetEmployeeStatusInput,
  TransferEmployeeInput,
  UpdateEmployeeInput,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import { requireAccountTarget } from '../common/auth/account-target';
import {
  assertBranchAccess,
  assertEmployeeReadAccess,
  canAccessAllBranches,
  canManageEmployees,
  canViewEmployeeDirectory,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

const EMPLOYEE_LIST_SELECT = {
  id: true,
  employeeNumber: true,
  fullName: true,
  email: true,
  phone: true,
  jobTitle: true,
  employmentType: true,
  status: true,
  branch: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

const MANAGED_EMPLOYEE_SELECT = {
  id: true,
  organizationId: true,
  branchId: true,
  departmentId: true,
  fullName: true,
  email: true,
  phone: true,
  jobTitle: true,
  employmentType: true,
  status: true,
  startDate: true,
} satisfies Prisma.EmployeeSelect;

type ManagedEmployee = Prisma.EmployeeGetPayload<{
  select: typeof MANAGED_EMPLOYEE_SELECT;
}>;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(input: CreateEmployeeInput, user: AuthUser) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: input.branchId },
      select: { id: true, organizationId: true },
    });

    if (!branch || branch.organizationId !== input.organizationId) {
      throw new NotFoundException('Branch not found');
    }

    if (input.departmentId) {
      const department = await this.prisma.department.findUnique({
        where: { id: input.departmentId },
        select: {
          id: true,
          organizationId: true,
          branchId: true,
        },
      });

      if (
        !department ||
        department.organizationId !== input.organizationId ||
        department.branchId !== input.branchId
      ) {
        throw new NotFoundException('Department not found');
      }
    }

    assertBranchAccess(user, input.organizationId, input.branchId);

    const employee = await this.prisma.employee.create({
      data: {
        ...input,
        startDate: new Date(input.startDate),
      },
    });

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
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

  async update(
    id: string,
    input: UpdateEmployeeInput,
    user: AuthUser,
  ) {
    const employee = await this.requireManagedEmployee(id, user);

    const data: Prisma.EmployeeUncheckedUpdateInput = {
      ...(input.fullName !== undefined
        ? { fullName: input.fullName }
        : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.jobTitle !== undefined
        ? { jobTitle: input.jobTitle }
        : {}),
      ...(input.employmentType !== undefined
        ? { employmentType: input.employmentType }
        : {}),
      ...(input.startDate !== undefined
        ? {
            startDate: new Date(
              `${input.startDate}T00:00:00.000Z`,
            ),
          }
        : {}),
    };

    const updated = await this.prisma.employee.update({
      where: { id },
      data,
    });

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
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

  async transfer(
    id: string,
    input: TransferEmployeeInput,
    user: AuthUser,
  ) {
    const employee = await this.requireManagedEmployee(id, user);

    if (!canAccessAllBranches(user)) {
      if (
        !user.branchId ||
        user.branchId !== employee.branchId ||
        input.branchId !== user.branchId
      ) {
        throw new ForbiddenException(
          'Branch managers cannot transfer employees outside their branch',
        );
      }
    }

    const targetBranch = await this.prisma.branch.findUnique({
      where: { id: input.branchId },
      select: { id: true, organizationId: true },
    });

    if (
      !targetBranch ||
      targetBranch.organizationId !== employee.organizationId
    ) {
      throw new NotFoundException('Branch not found');
    }

    const departmentId =
      input.departmentId === undefined
        ? targetBranch.id === employee.branchId
          ? employee.departmentId
          : null
        : input.departmentId;

    if (departmentId) {
      const department = await this.prisma.department.findUnique({
        where: { id: departmentId },
        select: {
          id: true,
          organizationId: true,
          branchId: true,
        },
      });

      if (
        !department ||
        department.organizationId !== employee.organizationId ||
        department.branchId !== targetBranch.id
      ) {
        throw new NotFoundException('Department not found');
      }
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        branchId: targetBranch.id,
        departmentId,
      },
    });

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: targetBranch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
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

  async setStatus(
    id: string,
    input: SetEmployeeStatusInput,
    user: AuthUser,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "employees" WHERE id = ${id}::uuid FOR UPDATE`;
      const employee = await this.requireManagedEmployee(id, user, tx);
      if (input.status !== 'active') {
        const linked = await tx.user.findUnique({
          where: { employeeId: id },
          select: { id: true },
        });
        if (linked) {
          const account = await requireAccountTarget(tx, linked.id, user);
          if (account.employeeId !== id) {
            throw new ConflictException('Employee account link changed. Retry the status change.');
          }
          await tx.user.update({
            where: { id: account.id },
            data: { status: 'inactive', tokenVersion: { increment: 1 } },
          });
        }
      }
      const updated = await tx.employee.update({
        where: { id },
        data: { status: input.status },
      });
      await tx.auditLog.create({
        data: {
          organizationId: employee.organizationId,
          branchId: employee.branchId,
          actorUserId: user.userId,
          actorRole: user.roles.join(','),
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

  async findAll(
    query: ListEmployeesQuery,
    user: AuthUser,
  ): Promise<EmployeeListResponse> {
    if (!canViewEmployeeDirectory(user)) {
      throw new ForbiddenException('Employee directory access denied');
    }

    let scopeBranchId = query.branchId;

    if (scopeBranchId) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: scopeBranchId },
      });

      if (!branch) {
        throw new NotFoundException('Branch not found');
      }

      assertBranchAccess(user, branch.organizationId, branch.id);
    } else if (!canAccessAllBranches(user)) {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      scopeBranchId = user.branchId;
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const where: Prisma.EmployeeWhereInput = {
      organizationId: user.organizationId,
      ...(scopeBranchId ? { branchId: scopeBranchId } : {}),
      ...(query.departmentId
        ? { departmentId: query.departmentId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              {
                fullName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                employeeNumber: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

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

  async findOne(id: string, user: AuthUser) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        branchId: true,
        departmentId: true,
        employeeNumber: true,
        fullName: true,
        email: true,
        phone: true,
        jobTitle: true,
        employmentType: true,
        status: true,
        startDate: true,
        createdAt: true,
        updatedAt: true,
        branch: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    assertEmployeeReadAccess(user, employee);
    return employee;
  }

  private async requireManagedEmployee(
    id: string,
    user: AuthUser,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<ManagedEmployee> {
    if (!canManageEmployees(user)) {
      throw new ForbiddenException('Employee management denied');
    }

    const employee = await db.employee.findUnique({
      where: { id },
      select: MANAGED_EMPLOYEE_SELECT,
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    assertEmployeeReadAccess(user, employee);
    return employee;
  }
}
