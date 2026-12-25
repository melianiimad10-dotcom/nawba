import { requestMetadata } from '../common/request-record';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateOvertimeRequestInput,
  DecideRequestInput,
  ListOvertimeQuery,
  OvertimeRequestDto,
  PagedResult,
} from '@nawba/shared';
import { AuditService, auditActor, auditScope } from '../audit/audit.service';
import { todayInTimeZone } from '../attendance/attendance.time';
import { requestScope, requireRequestEmployee, assertRequestManager } from '../common/request-access';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const OVERTIME_INCLUDE = {
  employee: {
    select: { fullName: true, employeeNumber: true },
  },
  branch: { select: { name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.OvertimeRequestInclude;

type OvertimeRecord = Prisma.OvertimeRequestGetPayload<{
  include: typeof OVERTIME_INCLUDE;
}>;

@Injectable()
export class OvertimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async createRequest(
    input: CreateOvertimeRequestInput,
    user: AuthUser,
  ): Promise<OvertimeRequestDto> {
    const employee = await requireRequestEmployee(this.prisma, user);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    const today = todayInTimeZone(timezone);

    if (input.date > today) {
      throw new BadRequestException(
        'Overtime cannot be requested for a future date',
      );
    }

    const date = new Date(`${input.date}T00:00:00.000Z`);
    const existing = await this.prisma.overtimeRequest.findFirst({
      where: {
        employeeId: employee.id,
        date,
        status: { in: ['pending', 'approved'] },
      },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException(
        'An overtime request already exists for that date',
      );
    }

    const request = await this.prisma.overtimeRequest.create({
      data: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        date,
        minutes: input.minutes,
        reason: input.reason,
        requestedByUserId: user.userId,
      },
      include: OVERTIME_INCLUDE,
    });

    await this.audit.record({
      ...auditScope(user, employee.organizationId, employee.branchId),
      action: 'overtime.requested',
      entityType: 'overtime_request',
      entityId: request.id,
      reason: input.reason,
      after: {
        date: input.date,
        minutes: input.minutes,
      },
    });

    await this.notifications.createForRoles({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      roleNames: ['branch_manager', 'hr_manager', 'accountant'],
      kind: 'overtime.requested',
      data: {
        overtimeRequestId: request.id,
        employeeId: employee.id,
        employeeName: employee.fullName,
      },
    });

    return this.toDto(request);
  }

  async listRequests(
    query: ListOvertimeQuery,
    user: AuthUser,
  ): Promise<PagedResult<OvertimeRequestDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.OvertimeRequestWhereInput = requestScope(user, query);

    if (query.from || query.to) {
      where.date = {
        ...(query.from
          ? { gte: new Date(`${query.from}T00:00:00.000Z`) }
          : {}),
        ...(query.to
          ? { lte: new Date(`${query.to}T00:00:00.000Z`) }
          : {}),
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.overtimeRequest.findMany({
        where,
        include: OVERTIME_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.overtimeRequest.count({ where }),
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
  ): Promise<OvertimeRequestDto> {
    const request = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: OVERTIME_INCLUDE,
    });

    if (!request) {
      throw new NotFoundException('Overtime request not found');
    }

    assertRequestManager(request, user);

    if (request.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    await this.prisma.$transaction(async (tx) => {
      // Claimed first: of two managers deciding together, only one succeeds.
      const claimed = await tx.overtimeRequest.updateMany({
        where: { id: id, status: 'pending' },
        data: {
          status: input.decision,
          decidedByUserId: user.userId,
          decisionNote: input.note,
          decidedAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Request is not pending');
      }

      await tx.auditLog.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          ...auditActor(user),
          action: `overtime.${input.decision}`,
          entityType: 'overtime_request',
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
        kind: `overtime.${input.decision}`,
        data: {
          overtimeRequestId: id,
          note: input.note ?? null,
        },
      });
    }

    const updated = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: OVERTIME_INCLUDE,
    });

    if (!updated) {
      throw new NotFoundException('Overtime request not found');
    }

    return this.toDto(updated);
  }

  private async organizationTimeZone(
    organizationId: string,
  ): Promise<string> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return organization?.timezone ?? 'Africa/Algiers';
  }

  private toDto(item: OvertimeRecord): OvertimeRequestDto {
    return {
      date: item.date.toISOString().slice(0, 10),
      minutes: item.minutes,
      ...requestMetadata(item),
    };
  }
}
