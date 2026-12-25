import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AuditLogDto,
  AuditLogQuery,
  PagedResult,
} from '@nawba/shared';
import { organizationTimeZone } from '../attendance/attendance.records';
import { dateRangeInTimeZone } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditInput {
  organizationId: string;
  branchId?: string;
  actorUserId?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  reason?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
}

/** Capture the acting account and all current roles at the time of a change. */
export function auditActor(user: AuthUser) {
  return { actorUserId: user.userId, actorRole: user.roles.join(',') };
}

/** Use the target branch for audit scope even when the actor manages several. */
export function auditScope(user: AuthUser, organizationId: string, branchId: string) {
  return { organizationId, branchId, ...auditActor(user) };
}

type AuditRow = Prisma.AuditLogGetPayload<{ include: { actor: { select: { fullName: true } } } }>;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditInput): Promise<void> {
    await this.prisma.auditLog.create({ data: input });
  }

  /**
   * Audit is mandatory for security-sensitive decisions. For high-volume
   * or non-critical events this keeps the primary action from failing if
   * the audit insert is temporarily unavailable.
   */
  async recordSafe(input: AuditInput): Promise<void> {
    try {
      await this.record(input);
    } catch {
      // Intentionally swallowed for best-effort events.
    }
  }

  /** The caller's own organization only, also for a global administrator. */
  async list(
    query: AuditLogQuery,
    user: AuthUser,
  ): Promise<PagedResult<AuditLogDto>> {
    const { organizationId } = user;
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.AuditLogWhereInput = {
      organizationId,
      ...(query.area ? { action: { startsWith: `${query.area}.` } } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
    };

    if (query.from || query.to) {
      const timezone = await organizationTimeZone(this.prisma, organizationId);
      where.createdAt = {
        ...(query.from ? { gte: dateRangeInTimeZone(query.from, timezone).start } : {}),
        ...(query.to ? { lt: dateRangeInTimeZone(query.to, timezone).end } : {}),
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { fullName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    const subjects = await this.subjectsOf(items, organizationId);

    return {
      items: items.map((item) => ({
        id: item.id,
        organizationId: item.organizationId,
        branchId: item.branchId,
        actorUserId: item.actorUserId,
        actorName: item.actor?.fullName ?? null,
        actorRole: item.actorRole,
        action: item.action,
        entityType: item.entityType,
        entityId: item.entityId,
        subject: (item.entityId && subjects.get(item.entityId)) || null,
        reason: item.reason,
        before: item.before as Record<string, unknown> | null,
        after: item.after as Record<string, unknown> | null,
        metadata: item.metadata as Record<string, unknown> | null,
        createdAt: item.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }

  /** Names behind the identifiers of one page, read in the same organization. */
  private async subjectsOf(items: AuditRow[], organizationId: string) {
    const idsOf = (type: string) =>
      items.flatMap(({ entityType, entityId }) =>
        entityType === type && entityId ? [entityId] : [],
      );
    const within = (type: string) => ({ where: { organizationId, id: { in: idsOf(type) } } });
    const person = { id: true, fullName: true };
    const requested = { id: true, employee: { select: { fullName: true } } };
    const place = { id: true, name: true };
    const [employees, users, corrections, leaves, overtime, branches, departments] =
      await Promise.all([
        this.prisma.employee.findMany({ ...within('employee'), select: person }),
        this.prisma.user.findMany({ ...within('user'), select: person }),
        this.prisma.attendanceAdjustment.findMany({
          ...within('attendance_adjustment'),
          select: requested,
        }),
        this.prisma.leaveRequest.findMany({ ...within('leave_request'), select: requested }),
        this.prisma.overtimeRequest.findMany({ ...within('overtime_request'), select: requested }),
        this.prisma.branch.findMany({ ...within('branch'), select: place }),
        this.prisma.department.findMany({ ...within('department'), select: place }),
      ]);
    return new Map([
      ...[...employees, ...users].map(({ id, fullName }) => [id, fullName] as const),
      ...[...corrections, ...leaves, ...overtime].map(
        ({ id, employee }) => [id, employee.fullName] as const,
      ),
      ...[...branches, ...departments].map(({ id, name }) => [id, name] as const),
    ]);
  }
}
