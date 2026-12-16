import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  DecideRequestInput,
  LeaveRequestDto,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertRequestManager } from '../common/request-access';
import { LEAVE_INCLUDE, toLeaveDto } from './leave.records';

@Injectable()
export class LeaveDecisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Approves or rejects a pending leave request inside an atomic balance transaction. */
  async decide(
    id: string,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<LeaveRequestDto> {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: LEAVE_INCLUDE,
    });
    if (!request) throw new NotFoundException('Leave request not found');
    assertRequestManager(request, user);
    if (request.status !== 'pending') {
      throw new BadRequestException('Request is not pending');
    }

    const balance = await this.loadAndValidateBalance(request, input.decision);
    await this.commitDecision(id, request, balance, input, user);
    await this.notifyEmployee(request, id, input);

    const updated = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: LEAVE_INCLUDE,
    });
    if (!updated) throw new NotFoundException('Leave request not found');
    return toLeaveDto(updated);
  }

  private async loadAndValidateBalance(
    request: {
      employeeId: string;
      leaveTypeId: string;
      startDate: Date;
      days: number;
    },
    decision: DecideRequestInput['decision'],
  ) {
    const year = request.startDate.getUTCFullYear();
    const balanceKey = {
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      year,
    };
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: balanceKey },
    });
    if (
      decision === 'approved' &&
      (!balance || balance.entitledDays - balance.usedDays < request.days)
    ) {
      throw new BadRequestException('Insufficient leave balance');
    }
    return balance;
  }

  private async commitDecision(
    id: string,
    request: {
      organizationId: string;
      branchId: string;
      days: number;
      reason: string | null;
    },
    balance: { id: string; entitledDays: number } | null,
    input: DecideRequestInput,
    user: AuthUser,
  ): Promise<void> {
    const decidedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      const decision = await tx.leaveRequest.updateMany({
        where: { id, status: 'pending' },
        data: {
          status: input.decision,
          decidedByUserId: user.userId,
          decisionNote: input.note,
          decidedAt,
        },
      });
      if (decision.count !== 1) {
        throw new BadRequestException('Request is not pending');
      }

      if (input.decision === 'approved' && balance) {
        const debit = await tx.leaveBalance.updateMany({
          where: {
            id: balance.id,
            entitledDays: balance.entitledDays,
            usedDays: { lte: balance.entitledDays - request.days },
          },
          data: { usedDays: { increment: request.days } },
        });
        if (debit.count !== 1) {
          throw new BadRequestException('Insufficient or changed leave balance');
        }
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
          after: { status: input.decision, note: input.note ?? null },
        },
      });
    });
  }

  private async notifyEmployee(
    request: { organizationId: string; employeeId: string },
    id: string,
    input: DecideRequestInput,
  ): Promise<void> {
    const employeeUser = await this.prisma.user.findUnique({
      where: { employeeId: request.employeeId },
      select: { id: true },
    });
    if (!employeeUser) return;
    await this.notifications.createForUser({
      organizationId: request.organizationId,
      userId: employeeUser.id,
      kind: `leave.${input.decision}`,
      data: { leaveRequestId: id, note: input.note ?? null },
    });
  }
}
