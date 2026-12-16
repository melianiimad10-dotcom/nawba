import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AuditLogDto,
  AuditLogQuery,
  PagedResult,
} from '@nawba/shared';
import { resolveAccessScope } from '../common/auth/access';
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

  async list(
    query: AuditLogQuery,
    user: AuthUser,
  ): Promise<PagedResult<AuditLogDto>> {
    const scope = resolveAccessScope(user);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.AuditLogWhereInput = {
      ...(scope === 'global'
        ? {}
        : { organizationId: user.organizationId }),
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType
        ? { entityType: query.entityType }
        : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
    };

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
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        organizationId: item.organizationId,
        branchId: item.branchId,
        actorUserId: item.actorUserId,
        actorRole: item.actorRole,
        action: item.action,
        entityType: item.entityType,
        entityId: item.entityId,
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
}
