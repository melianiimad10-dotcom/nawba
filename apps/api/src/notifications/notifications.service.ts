import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  NotificationDto,
  NotificationQuery,
  PagedResult,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async createForUser(input: {
    organizationId: string;
    userId: string;
    kind: string;
    data?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.prisma.notification.create({ data: input });
  }

  async createForRoles(input: {
    organizationId: string;
    branchId?: string;
    roleNames: string[];
    kind: string;
    data?: Prisma.InputJsonValue;
  }): Promise<void> {
    const users = await this.prisma.user.findMany({
      where: {
        organizationId: input.organizationId,
        status: 'active',
        ...(input.branchId ? { branchId: input.branchId } : {}),
        userRoles: {
          some: {
            organizationId: input.organizationId,
            role: { name: { in: input.roleNames } },
          },
        },
      },
      select: { id: true },
    });

    if (users.length === 0) {
      return;
    }

    await this.prisma.notification.createMany({
      data: users.map((user) => ({
        organizationId: input.organizationId,
        userId: user.id,
        kind: input.kind,
        data: input.data,
      })),
    });
  }

  async list(
    user: AuthUser,
    query: NotificationQuery,
  ): Promise<PagedResult<NotificationDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.NotificationWhereInput = {
      userId: user.userId,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        data: item.data as Record<string, unknown> | null,
        readAt: item.readAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }

  async markRead(
    user: AuthUser,
    id: string,
  ): Promise<{ ok: true }> {
    const found = await this.prisma.notification.findFirst({
      where: { id, userId: user.userId },
      select: { id: true },
    });

    if (!found) {
      throw new NotFoundException('Notification not found');
    }

    await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });

    return { ok: true };
  }

  async markAllRead(user: AuthUser): Promise<{ ok: true }> {
    await this.prisma.notification.updateMany({
      where: { userId: user.userId, readAt: null },
      data: { readAt: new Date() },
    });

    return { ok: true };
  }

  unreadCount(user: AuthUser): Promise<number> {
    return this.prisma.notification.count({
      where: { userId: user.userId, readAt: null },
    });
  }
}
