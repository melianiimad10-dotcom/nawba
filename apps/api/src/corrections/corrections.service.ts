import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CorrectionRequestDto,
  CreateCorrectionInput,
  DecideRequestInput,
  ListCorrectionsQuery,
  PagedResult,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import { AttendanceService } from '../attendance/attendance.service';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const ADJUSTMENT_INCLUDE = {
  employee: {
    select: { fullName: true, employeeNumber: true },
  },
  branch: { select: { name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.AttendanceAdjustmentInclude;

type AdjustmentRecord = Prisma.AttendanceAdjustmentGetPayload<{
  include: typeof ADJUSTMENT_INCLUDE;
}>;

@Injectable()
export class CorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly attendance: AttendanceService,
  ) {}

  async create(
    input: CreateCorrectionInput,
    user: AuthUser,
  ): Promise<CorrectionRequestDto> {
    const employee = await this.requireEmployee(user);

    const adjustment = await this.prisma.attendanceAdjustment.create({
      data: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        type: input.type,
        occurredAt: new Date(input.occurredAt),
        reason: input.reason,
        requestedByUserId: user.userId,
      },
      include: ADJUSTMENT_INCLUDE,
    });

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'attendance.correction.requested',
      entityType: 'attendance_adjustment',
      entityId: adjustment.id,
      reason: input.reason,
      after: {
        type: input.type,
        occurredAt: input.occurredAt,
      },
    });

    await this.notifications.createForRoles({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      roleNames: ['branch_manager', 'hr_manager'],
      kind: 'attendance.correction.requested',
      data: {
        adjustmentId: adjustment.id,
        employeeId: employee.id,
        employeeName: employee.fullName,
      },
    });

    return this.toDto(adjustment);
  }

  async list(
    query: ListCorrectionsQuery,
    user: AuthUser,
  ): Promise<PagedResult<CorrectionRequestDto>> {
    const scope = resolveAccessScope(user);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.AttendanceAdjustmentWhereInput = {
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
      this.prisma.attendanceAdjustment.findMany({
        where,
        include: ADJUSTMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.attendanceAdjustment.count({ where }),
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
  ): Promise<CorrectionRequestDto> {
    const adjustment = await this.prisma.attendanceAdjustment.findUnique({
      where: { id },
      include: ADJUSTMENT_INCLUDE,
    });

    if (!adjustment) {
      throw new NotFoundException('Correction request not found');
    }

    this.assertManagerScope(adjustment, user);

    if (adjustment.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    const decidedAt = new Date();

    try {
      if (input.decision === 'approved') {
        await this.prisma.$transaction(async (tx) => {
          await tx.attendanceEvent.create({
            data: {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              employeeId: adjustment.employeeId,
              type: adjustment.type,
              source: 'manual',
              occurredAt: adjustment.occurredAt,
              reason: `Correction approved: ${adjustment.reason}`,
              createdByUserId: user.userId,
            },
          });

          await tx.attendanceAdjustment.update({
            where: { id },
            data: {
              status: 'approved',
              decidedByUserId: user.userId,
              decisionNote: input.note,
              decidedAt,
            },
          });

          await tx.auditLog.create({
            data: {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              actorUserId: user.userId,
              actorRole: user.roles.join(','),
              action: 'attendance.correction.approved',
              entityType: 'attendance_adjustment',
              entityId: id,
              reason: adjustment.reason,
              after: {
                status: 'approved',
                note: input.note ?? null,
              },
            },
          });
        });

        await this.attendance.recalculate(
          {
            employeeId: adjustment.employeeId,
            date: adjustment.occurredAt.toISOString().slice(0, 10),
          },
          user,
        );
      } else {
        await this.prisma.$transaction(async (tx) => {
          await tx.attendanceAdjustment.update({
            where: { id },
            data: {
              status: 'rejected',
              decidedByUserId: user.userId,
              decisionNote: input.note,
              decidedAt,
            },
          });

          await tx.auditLog.create({
            data: {
              organizationId: adjustment.organizationId,
              branchId: adjustment.branchId,
              actorUserId: user.userId,
              actorRole: user.roles.join(','),
              action: 'attendance.correction.rejected',
              entityType: 'attendance_adjustment',
              entityId: id,
              reason: adjustment.reason,
              after: {
                status: 'rejected',
                note: input.note ?? null,
              },
            },
          });
        });
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'An attendance event already exists at that time',
        );
      }
      throw error;
    }

    const employeeUser = await this.prisma.user.findUnique({
      where: { employeeId: adjustment.employeeId },
      select: { id: true },
    });

    if (employeeUser) {
      await this.notifications.createForUser({
        organizationId: adjustment.organizationId,
        userId: employeeUser.id,
        kind: `attendance.correction.${input.decision}`,
        data: {
          adjustmentId: id,
          note: input.note ?? null,
        },
      });
    }

    const updated = await this.prisma.attendanceAdjustment.findUnique({
      where: { id },
      include: ADJUSTMENT_INCLUDE,
    });

    if (!updated) {
      throw new NotFoundException('Correction request not found');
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

  private assertManagerScope(
    adjustment: { organizationId: string; branchId: string },
    user: AuthUser,
  ): void {
    const scope = resolveAccessScope(user);

    if (scope === 'global') {
      return;
    }

    if (adjustment.organizationId !== user.organizationId) {
      throw new ForbiddenException('Organization access denied');
    }

    if (scope === 'organization') {
      return;
    }

    if (scope === 'branch' && adjustment.branchId === user.branchId) {
      return;
    }

    throw new ForbiddenException('Manager access denied');
  }

  private toDto(item: AdjustmentRecord): CorrectionRequestDto {
    return {
      id: item.id,
      employeeId: item.employeeId,
      employeeName: item.employee.fullName,
      employeeNumber: item.employee.employeeNumber,
      branchId: item.branchId,
      branchName: item.branch.name,
      type: item.type,
      occurredAt: item.occurredAt.toISOString(),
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
