import { Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

interface NotifiedSwap {
  id: string;
  organizationId: string;
  branchId: string;
}

/**
 * Sent once the change is saved. A failure is logged: it must not make a saved
 * decision look refused.
 */
@Injectable()
export class SwapNotices {
  private readonly logger = new Logger(SwapNotices.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async toEmployees(swap: NotifiedSwap, employeeIds: string[], kind: string): Promise<void> {
    await this.safely(async () => {
      const users = await this.prisma.user.findMany({
        where: {
          organizationId: swap.organizationId,
          employeeId: { in: employeeIds },
          status: 'active',
        },
        select: { id: true },
      });
      for (const { id: userId } of users) {
        await this.notifications.createForUser({
          organizationId: swap.organizationId,
          userId,
          kind,
          data: { swapId: swap.id },
        });
      }
    });
  }

  /** The same people as for a leave request. */
  async toManagers(swap: NotifiedSwap): Promise<void> {
    await this.safely(() =>
      this.notifications.createForRoles({
        organizationId: swap.organizationId,
        branchId: swap.branchId,
        roleNames: ['branch_manager', 'hr_manager'],
        kind: 'swap.waiting_manager',
        data: { swapId: swap.id },
      }),
    );
  }

  private async safely(send: () => Promise<void>): Promise<void> {
    try {
      await send();
    } catch (error) {
      this.logger.warn(
        `Notification not sent: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }
  }
}
