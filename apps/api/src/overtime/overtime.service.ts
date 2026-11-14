import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateOvertimeRequestInput,
  DecideRequestInput,
  ListOvertimeQuery,
  OvertimeRequestDto,
  PagedResult,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import { todayInTimeZone } from '../attendance/attendance.time';
import { resolveAccessScope } from '../common/auth/access';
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
    const employee = await this.requireEmployee(user);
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
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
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
    const scope = resolveAccessScope(user);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.OvertimeRequestWhereInput = {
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

    this.assertManagerScope(request, user);

    if (request.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    const decidedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.overtimeRequest.update({
        where: { id },
        data: {
          status: input.decision,
          decidedByUserId: user.userId,
          decisionNote: input.note,
          decidedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          actorUserId: user.userId,
          actorRole: user.roles.join(','),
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

  private async organizationTimeZone(
    organizationId: string,
  ): Promise<string> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return organization?.timezone ?? 'Africa/Algiers';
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

  private toDto(item: OvertimeRecord): OvertimeRequestDto {
    return {
      id: item.id,
      employeeId: item.employeeId,
      employeeName: item.employee.fullName,
      employeeNumber: item.employee.employeeNumber,
      branchId: item.branchId,
      branchName: item.branch.name,
      date: item.date.toISOString().slice(0, 10),
      minutes: item.minutes,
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
