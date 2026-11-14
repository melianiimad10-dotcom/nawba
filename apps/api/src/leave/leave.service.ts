import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateLeaveRequestInput,
  CreateLeaveTypeInput,
  DecideRequestInput,
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveTypeDto,
  ListLeaveQuery,
  PagedResult,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const LEAVE_INCLUDE = {
  employee: {
    select: { fullName: true, employeeNumber: true },
  },
  branch: { select: { name: true } },
  leaveType: { select: { name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.LeaveRequestInclude;

type LeaveRecord = Prisma.LeaveRequestGetPayload<{
  include: typeof LEAVE_INCLUDE;
}>;

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async listTypes(user: AuthUser): Promise<LeaveTypeDto[]> {
    const types = await this.prisma.leaveType.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: 'asc' },
    });

    return types.map((type) => ({
      id: type.id,
      code: type.code,
      name: type.name,
      paid: type.paid,
      accrualDays: type.accrualDays,
    }));
  }

  async createType(
    input: CreateLeaveTypeInput,
    user: AuthUser,
  ): Promise<LeaveTypeDto> {
    const type = await this.prisma.leaveType.upsert({
      where: {
        organizationId_code: {
          organizationId: user.organizationId,
          code: input.code,
        },
      },
      update: {
        name: input.name,
        paid: input.paid,
        accrualDays: input.accrualDays,
      },
      create: {
        organizationId: user.organizationId,
        code: input.code,
        name: input.name,
        paid: input.paid,
        accrualDays: input.accrualDays,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'leave.type.upserted',
      entityType: 'leave_type',
      entityId: type.id,
      after: {
        code: type.code,
        name: type.name,
        paid: type.paid,
        accrualDays: type.accrualDays,
      },
    });

    return {
      id: type.id,
      code: type.code,
      name: type.name,
      paid: type.paid,
      accrualDays: type.accrualDays,
    };
  }

  async balances(
    user: AuthUser,
    employeeId?: string,
  ): Promise<LeaveBalanceDto[]> {
    const scope = resolveAccessScope(user);
    const targetEmployeeIds = await this.resolveEmployeeIds(
      scope,
      user,
      employeeId,
    );

    const balances = await this.prisma.leaveBalance.findMany({
      where: {
        organizationId: user.organizationId,
        employeeId: { in: targetEmployeeIds },
      },
      include: { leaveType: { select: { name: true } } },
      orderBy: [{ year: 'desc' }, { leaveType: { name: 'asc' } }],
    });

    return balances.map((balance) => ({
      id: balance.id,
      leaveTypeId: balance.leaveTypeId,
      leaveTypeName: balance.leaveType.name,
      year: balance.year,
      entitledDays: balance.entitledDays,
      usedDays: balance.usedDays,
      remainingDays: Math.max(
        0,
        balance.entitledDays - balance.usedDays,
      ),
    }));
  }

  async createRequest(
    input: CreateLeaveRequestInput,
    user: AuthUser,
  ): Promise<LeaveRequestDto> {
    const employee = await this.requireEmployee(user);
    const leaveType = await this.prisma.leaveType.findUnique({
      where: { id: input.leaveTypeId },
      select: {
        id: true,
        organizationId: true,
        name: true,
        accrualDays: true,
      },
    });

    if (
      !leaveType ||
      leaveType.organizationId !== employee.organizationId
    ) {
      throw new NotFoundException('Leave type not found');
    }

    const startDate = new Date(`${input.startDate}T00:00:00.000Z`);
    const endDate = new Date(`${input.endDate}T00:00:00.000Z`);
    const days =
      Math.round(
        (endDate.getTime() - startDate.getTime()) / 86_400_000,
      ) + 1;

    const overlap = await this.prisma.leaveRequest.findFirst({
      where: {
        employeeId: employee.id,
        status: { in: ['pending', 'approved'] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });

    if (overlap) {
      throw new BadRequestException(
        'An overlapping leave request already exists',
      );
    }

    const year = Number(input.startDate.slice(0, 4));
    const balance = await this.prisma.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          year,
        },
      },
    });

    const entitledDays = balance?.entitledDays ?? leaveType.accrualDays;
    const usedDays = balance?.usedDays ?? 0;

    if (entitledDays - usedDays < days) {
      throw new BadRequestException('Insufficient leave balance');
    }

    const request = await this.prisma.leaveRequest.create({
      data: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        startDate,
        endDate,
        days,
        reason: input.reason,
        requestedByUserId: user.userId,
      },
      include: LEAVE_INCLUDE,
    });

    if (!balance) {
      await this.prisma.leaveBalance.create({
        data: {
          organizationId: employee.organizationId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          year,
          entitledDays,
          usedDays: 0,
        },
      });
    }

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'leave.requested',
      entityType: 'leave_request',
      entityId: request.id,
      reason: input.reason,
      after: {
        leaveType: leaveType.name,
        startDate: input.startDate,
        endDate: input.endDate,
        days,
      },
    });

    await this.notifications.createForRoles({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      roleNames: ['branch_manager', 'hr_manager'],
      kind: 'leave.requested',
      data: {
        leaveRequestId: request.id,
        employeeId: employee.id,
        employeeName: employee.fullName,
      },
    });

    return this.toDto(request);
  }

  async listRequests(
    query: ListLeaveQuery,
    user: AuthUser,
  ): Promise<PagedResult<LeaveRequestDto>> {
    const scope = resolveAccessScope(user);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.LeaveRequestWhereInput = {
      organizationId: user.organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    };

    if (scope === 'self') {
      if (!user.employeeId) {
        throw new ForbiddenException('Employee account is not linked');
      }
      if (query.employeeId && query.employeeId !== user.employeeId) {
        throw new ForbiddenException('Employee access denied');
      }
      where.employeeId = user.employeeId;
    } else if (scope === 'branch') {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      where.branchId = user.branchId;
    }

    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from
          ? { gte: new Date(`${query.from}T00:00:00.000Z`) }
          : {}),
        ...(query.to
          ? { lte: new Date(`${query.to}T23:59:59.999Z`) }
          : {}),
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where,
        include: LEAVE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.leaveRequest.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toDto(item)),
      total,
      page,
      pageSize,
    };
  }

  async decide(
    id: string,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<LeaveRequestDto> {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: LEAVE_INCLUDE,
    });

    if (!request) {
      throw new NotFoundException('Leave request not found');
    }

    this.assertManagerScope(request, user);

    if (request.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    const year = request.startDate.getUTCFullYear();
    const balance = await this.prisma.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: request.employeeId,
          leaveTypeId: request.leaveTypeId,
          year,
        },
      },
    });

    if (input.decision === 'approved') {
      if (!balance || balance.entitledDays - balance.usedDays < request.days) {
        throw new BadRequestException('Insufficient leave balance');
      }
    }

    const decidedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.leaveRequest.update({
        where: { id },
        data: {
          status: input.decision,
          decidedByUserId: user.userId,
          decisionNote: input.note,
          decidedAt,
        },
      });

      if (input.decision === 'approved') {
        await tx.leaveBalance.update({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId: request.employeeId,
              leaveTypeId: request.leaveTypeId,
              year,
            },
          },
          data: { usedDays: { increment: request.days } },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          actorUserId: user.userId,
          actorRole: user.roles.join(','),
          action: `leave.${input.decision}`,
          entityType: 'leave_request',
          entityId: id,
          reason: request.reason,
          after: {
            status: input.decision,
            note: input.note ?? null,
          },
        },
      });
    });

    const employeeUser = await this.prisma.user.findUnique({
      where: { employeeId: request.employeeId },
      select: { id: true },
    });

    if (employeeUser) {
      await this.notifications.createForUser({
        organizationId: request.organizationId,
        userId: employeeUser.id,
        kind: `leave.${input.decision}`,
        data: {
          leaveRequestId: id,
          note: input.note ?? null,
        },
      });
    }

    const updated = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: LEAVE_INCLUDE,
    });

    if (!updated) {
      throw new NotFoundException('Leave request not found');
    }

    return this.toDto(updated);
  }

  private async resolveEmployeeIds(
    scope: ReturnType<typeof resolveAccessScope>,
    user: AuthUser,
    employeeId?: string,
  ): Promise<string[]> {
    if (scope === 'self') {
      if (!user.employeeId) {
        throw new ForbiddenException('Employee account is not linked');
      }
      if (employeeId && employeeId !== user.employeeId) {
        throw new ForbiddenException('Employee access denied');
      }
      return [user.employeeId];
    }

    if (employeeId) {
      const employee = await this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, organizationId: true, branchId: true },
      });

      if (!employee || employee.organizationId !== user.organizationId) {
        throw new NotFoundException('Employee not found');
      }

      if (scope === 'branch' && employee.branchId !== user.branchId) {
        throw new ForbiddenException('Branch access denied');
      }

      return [employee.id];
    }

    const where: Prisma.EmployeeWhereInput = {
      organizationId: user.organizationId,
      ...(scope === 'branch'
        ? { branchId: user.branchId ?? '__none__' }
        : {}),
    };

    const employees = await this.prisma.employee.findMany({
      where,
      select: { id: true },
    });

    return employees.map((employee) => employee.id);
  }

  private async requireEmployee(user: AuthUser) {
    if (!user.employeeId) {
      throw new ForbiddenException('Employee account is not linked');
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: user.employeeId },
      select: {
        id: true,
        fullName: true,
        organizationId: true,
        branchId: true,
        status: true,
      },
    });

    if (!employee || employee.organizationId !== user.organizationId) {
      throw new ForbiddenException('Employee access denied');
    }

    if (employee.status !== 'active') {
      throw new ForbiddenException('Employee account is not active');
    }

    return employee;
  }

  private assertManagerScope(
    request: { organizationId: string; branchId: string },
    user: AuthUser,
  ): void {
    const scope = resolveAccessScope(user);

    if (scope === 'global') {
      return;
    }

    if (request.organizationId !== user.organizationId) {
      throw new ForbiddenException('Organization access denied');
    }

    if (scope === 'organization') {
      return;
    }

    if (scope === 'branch' && request.branchId === user.branchId) {
      return;
    }

    throw new ForbiddenException('Manager access denied');
  }

  private toDto(item: LeaveRecord): LeaveRequestDto {
    return {
      id: item.id,
      employeeId: item.employeeId,
      employeeName: item.employee.fullName,
      employeeNumber: item.employee.employeeNumber,
      branchId: item.branchId,
      branchName: item.branch.name,
      leaveTypeId: item.leaveTypeId,
      leaveTypeName: item.leaveType.name,
      startDate: item.startDate.toISOString().slice(0, 10),
      endDate: item.endDate.toISOString().slice(0, 10),
      days: item.days,
      reason: item.reason,
      status: item.status,
      requestedByUserId: item.requestedByUserId,
      requestedByName: item.requestedBy.fullName,
      decidedByUserId: item.decidedByUserId,
      decidedByName: item.decidedBy?.fullName ?? null,
      decisionNote: item.decisionNote,
      decidedAt: item.decidedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    };
  }
}
