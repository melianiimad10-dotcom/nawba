import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateLeaveRequestInput,
  CreateLeaveTypeInput,
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveTypeDto,
  ListLeaveQuery,
  PagedResult,
} from '@nawba/shared';
import { AuditService, auditActor, auditScope } from '../audit/audit.service';
import { requestScope, requireRequestEmployee } from '../common/request-access';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { resolveLeaveEmployeeIds } from './leave.access';
import { LEAVE_INCLUDE, toLeaveDto } from './leave.records';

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
      ...auditActor(user),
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
    const targetEmployeeIds = await resolveLeaveEmployeeIds(
      this.prisma,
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

  /** Creates a leave request after checking overlap and available leave balance. */
  async createRequest(
    input: CreateLeaveRequestInput,
    user: AuthUser,
  ): Promise<LeaveRequestDto> {
    const employee = await requireRequestEmployee(this.prisma, user);
    const { leaveType, startDate, endDate, days, year, balance, entitledDays } =
      await this.validateLeaveRequest(employee, input);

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

    await this.recordRequestSideEffects(
      employee,
      request.id,
      leaveType.name,
      days,
      input,
      user,
    );
    return toLeaveDto(request);
  }

  private async validateLeaveRequest(
    employee: Awaited<ReturnType<typeof requireRequestEmployee>>,
    input: CreateLeaveRequestInput,
  ) {
    const leaveType = await this.prisma.leaveType.findUnique({
      where: { id: input.leaveTypeId },
      select: { id: true, organizationId: true, name: true, accrualDays: true },
    });
    if (!leaveType || leaveType.organizationId !== employee.organizationId) {
      throw new NotFoundException('Leave type not found');
    }

    const startDate = new Date(`${input.startDate}T00:00:00.000Z`);
    const endDate = new Date(`${input.endDate}T00:00:00.000Z`);
    const days =
      Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;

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
    const balanceKey = {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      year,
    };
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: balanceKey },
    });
    const entitledDays = balance?.entitledDays ?? leaveType.accrualDays;
    if (entitledDays - (balance?.usedDays ?? 0) < days) {
      throw new BadRequestException('Insufficient leave balance');
    }
    return { leaveType, startDate, endDate, days, year, balance, entitledDays };
  }

  private async recordRequestSideEffects(
    employee: Awaited<ReturnType<typeof requireRequestEmployee>>,
    requestId: string,
    leaveTypeName: string,
    days: number,
    input: CreateLeaveRequestInput,
    user: AuthUser,
  ): Promise<void> {
    await this.audit.record({
      ...auditScope(user, employee.organizationId, employee.branchId),
      action: 'leave.requested',
      entityType: 'leave_request',
      entityId: requestId,
      reason: input.reason,
      after: {
        leaveType: leaveTypeName,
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
        leaveRequestId: requestId,
        employeeId: employee.id,
        employeeName: employee.fullName,
      },
    });
  }

  async listRequests(
    query: ListLeaveQuery,
    user: AuthUser,
  ): Promise<PagedResult<LeaveRequestDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.LeaveRequestWhereInput = requestScope(user, query);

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
      items: items.map((item) => toLeaveDto(item)),
      total,
      page,
      pageSize,
    };
  }
}
