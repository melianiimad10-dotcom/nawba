import { requestMetadata } from '../common/request-record';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CorrectionRequestDto,
  CreateCorrectionInput,
  DecideRequestInput,
  ListCorrectionsQuery,
  PagedResult,
} from '@nawba/shared';
import { AuditService, auditActor, auditScope } from '../audit/audit.service';
import { AttendanceService } from '../attendance/attendance.service';
import { requestScope, requireRequestEmployee, assertRequestManager } from '../common/request-access';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const ADJUSTMENT_INCLUDE = {
  employee: { select: { fullName: true, employeeNumber: true } },
  branch: { select: { name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.AttendanceAdjustmentInclude;

type AdjustmentRecord = Prisma.AttendanceAdjustmentGetPayload<{
  include: typeof ADJUSTMENT_INCLUDE;
}>;

/** Handles employee attendance correction submissions and manager decisions. */
@Injectable()
export class CorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly attendance: AttendanceService,
  ) {}

  /** Submits a new attendance correction request for the active employee. */
  async create(
    input: CreateCorrectionInput,
    user: AuthUser,
  ): Promise<CorrectionRequestDto> {
    const employee = await requireRequestEmployee(this.prisma, user);
    if (new Date(input.occurredAt).getTime() > Date.now()) {
      throw new BadRequestException('A correction is about the past');
    }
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
      ...auditScope(user, employee.organizationId, employee.branchId),
      action: 'attendance.correction.requested',
      entityType: 'attendance_adjustment',
      entityId: adjustment.id,
      reason: input.reason,
      after: { type: input.type, occurredAt: input.occurredAt },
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

  /** Lists paginated attendance correction requests within the caller's scope. */
  async list(
    query: ListCorrectionsQuery,
    user: AuthUser,
  ): Promise<PagedResult<CorrectionRequestDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = this.buildListWhere(query, user);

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

    return { items: items.map((item) => this.toDto(item)), total, page, pageSize };
  }

  /** Approves or rejects a pending correction request and updates attendance if approved. */
  async decide(
    id: string,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<CorrectionRequestDto> {
    const adjustment = await this.prisma.attendanceAdjustment.findUnique({
      where: { id },
      include: ADJUSTMENT_INCLUDE,
    });
    if (!adjustment) throw new NotFoundException('Correction request not found');
    assertRequestManager(adjustment, user);
    if (adjustment.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    await this.applyDecision(adjustment, input, user);
    await this.notifyDecision(adjustment, input);

    const updated = await this.prisma.attendanceAdjustment.findUnique({
      where: { id },
      include: ADJUSTMENT_INCLUDE,
    });
    if (!updated) throw new NotFoundException('Correction request not found');
    return this.toDto(updated);
  }

  /**
   * Records the decision atomically, then recalculates the day when approved.
   * The original attendance events are never edited: an approved correction
   * adds a new manual event next to them, and the request keeps the audit trail.
   */
  private async applyDecision(
    adjustment: AdjustmentRecord,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<void> {
    try {
      await this.prisma.$transaction((tx) =>
        this.writeDecision(tx, adjustment, input, user),
      );
      if (input.decision === 'approved') {
        await this.attendance.recalculate(
          {
            employeeId: adjustment.employeeId,
            date: adjustment.occurredAt.toISOString().slice(0, 10),
          },
          user,
        );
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
  }

  /** Writes the corrected event (if approved), the decision and its audit log. */
  private async writeDecision(
    tx: Prisma.TransactionClient,
    adjustment: AdjustmentRecord,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<void> {
    // Claimed first: of two managers deciding together, only one succeeds.
    const claimed = await tx.attendanceAdjustment.updateMany({
      where: { id: adjustment.id, status: 'pending' },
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
    if (input.decision === 'approved') {
      await tx.attendanceEvent.create({
        data: this.correctedEventData(adjustment, user),
      });
    }

    await tx.auditLog.create({
      data: {
        organizationId: adjustment.organizationId,
        branchId: adjustment.branchId,
        ...auditActor(user),
        action: `attendance.correction.${input.decision}`,
        entityType: 'attendance_adjustment',
        entityId: adjustment.id,
        reason: adjustment.reason,
        after: { status: input.decision, note: input.note ?? null },
      },
    });
  }

  private correctedEventData(
    adjustment: AdjustmentRecord,
    user: AuthUser,
  ): Prisma.AttendanceEventUncheckedCreateInput {
    return {
      organizationId: adjustment.organizationId,
      branchId: adjustment.branchId,
      employeeId: adjustment.employeeId,
      type: adjustment.type,
      source: 'manual',
      occurredAt: adjustment.occurredAt,
      reason: `Correction approved: ${adjustment.reason}`,
      createdByUserId: user.userId,
    };
  }

  private async notifyDecision(
    adjustment: AdjustmentRecord,
    input: DecideRequestInput,
  ): Promise<void> {
    const employeeUser = await this.prisma.user.findUnique({
      where: { employeeId: adjustment.employeeId },
      select: { id: true },
    });
    if (!employeeUser) return;
    await this.notifications.createForUser({
      organizationId: adjustment.organizationId,
      userId: employeeUser.id,
      kind: `attendance.correction.${input.decision}`,
      data: { adjustmentId: adjustment.id, note: input.note ?? null },
    });
  }

  private buildListWhere(
    query: ListCorrectionsQuery,
    user: AuthUser,
  ): Prisma.AttendanceAdjustmentWhereInput {
    const where: Prisma.AttendanceAdjustmentWhereInput = requestScope(user, query);

    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
      };
    }
    return where;
  }

  private toDto(item: AdjustmentRecord): CorrectionRequestDto {
    return {
      type: item.type,
      occurredAt: item.occurredAt.toISOString(),
      ...requestMetadata(item),
    };
  }
}
