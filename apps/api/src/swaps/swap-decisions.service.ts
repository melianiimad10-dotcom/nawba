import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SWAP_SIDES,
  swapRows,
  type DecideSwapInput,
  type SwapDto,
  type SwapPair,
  type SwapRow,
} from '@nawba/shared';
import { organizationTimeZone } from '../attendance/attendance.records';
import { todayInTimeZone } from '../attendance/attendance.time';
import { auditScope } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { toDate } from '../shifts/shifts.records';
import { managesBranch, sideOf } from './swaps.access';
import { SwapNotices } from './swaps.notices';
import {
  agreedDays,
  checkSwap,
  loadPeople,
  swapPeriod,
  type Db,
  type SwapRecord,
} from './swaps.records';
import { SwapsService } from './swaps.service';

/** A manager's decision. Approval writes ordinary shift assignments. */
@Injectable()
export class SwapDecisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly swaps: SwapsService,
    private readonly notices: SwapNotices,
  ) {}

  async decide(id: string, input: DecideSwapInput, user: AuthUser): Promise<SwapDto> {
    const swap = await this.swaps.requireSwap(id, user);
    if (sideOf(user, swap)) {
      throw new ForbiddenException('Nobody decides an exchange they take part in');
    }
    if (!managesBranch(user, swap.branchId)) {
      throw new ForbiddenException('Manager access denied');
    }
    const today = todayInTimeZone(
      await organizationTimeZone(this.prisma, swap.organizationId),
    );
    await this.prisma.$transaction(async (tx) => {
      await lock(tx, swap);
      const { count } = await tx.shiftSwap.updateMany({
        where: { id, status: 'waiting_manager' },
        data: {
          status: input.decision,
          decidedByUserId: user.userId,
          decisionNote: input.note || null,
          decidedAt: new Date(),
        },
      });
      if (count !== 1) throw new ConflictException('This request is not waiting any more');
      const written = input.decision === 'approved' ? await exchange(tx, swap, today) : null;
      await tx.auditLog.create({
        data: {
          ...auditScope(user, swap.organizationId, swap.branchId),
          action: `swap.${input.decision}`,
          entityType: 'shift_swap',
          entityId: id,
          reason: swap.reason,
          ...(written ? { before: { assignments: written.removed } } : {}),
          after: {
            status: input.decision,
            note: input.note || null,
            ...(written ? { assignments: written.added } : {}),
          },
        },
      });
    });
    await this.notices.toEmployees(
      swap,
      [swap.requesterId, swap.colleagueId],
      `swap.${input.decision}`,
    );
    return this.swaps.one(id, user);
  }
}

/**
 * Holds everything the rules read until the end of the transaction. The branch
 * comes first, as when a rota is applied. Locking an employee also makes a new
 * assignment or leave request for that person wait.
 */
async function lock(tx: Db, { branchId, requesterId, colleagueId }: SwapRecord) {
  await tx.$queryRaw`SELECT id FROM branches WHERE id = ${branchId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM employees
    WHERE id IN (${requesterId}::uuid, ${colleagueId}::uuid) ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM shift_assignments
    WHERE "employeeId" IN (${requesterId}::uuid, ${colleagueId}::uuid) ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM leave_requests
    WHERE "employeeId" IN (${requesterId}::uuid, ${colleagueId}::uuid) ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM shifts WHERE id IN (
      SELECT "shiftId" FROM shift_assignments
      WHERE "employeeId" IN (${requesterId}::uuid, ${colleagueId}::uuid)
    ) ORDER BY id FOR SHARE`;
}

/** Checks the rules again on locked rows, then replaces the shifts of both people. */
async function exchange(tx: Db, swap: SwapRecord, today: string) {
  const { organizationId, requesterId, colleagueId } = swap;
  const period = swapPeriod(swap);
  const people = await loadPeople(tx, organizationId, [requesterId, colleagueId], period);
  const agreed = (await agreedDays(tx, [swap.id])).get(swap.id) ?? [];
  const { pair, problems } = checkSwap(people, swap, period, today, agreed);
  if (!pair || problems.length > 0) {
    throw new ConflictException('A rule forbids this exchange');
  }
  const plans = SWAP_SIDES.map((side) => {
    const employeeId = side === 'requester' ? requesterId : colleagueId;
    return { employeeId, ...rowsOf(pair, side, period) };
  });
  // Removed first: the same person, shift and first day may be written again.
  await tx.shiftAssignment.deleteMany({
    where: { id: { in: plans.flatMap(({ ids }) => ids) } },
  });
  await tx.shiftAssignment.createMany({
    data: plans.flatMap(({ employeeId, added }) =>
      added.map(({ shiftId, branchId, from, to }) => ({
        organizationId,
        branchId,
        employeeId,
        shiftId,
        effectiveFrom: toDate(from),
        effectiveTo: to ? toDate(to) : null,
      })),
    ),
  });
  const signed = (key: 'removed' | 'added') =>
    plans.flatMap((plan) =>
      plan[key].map((row) => ({ employeeId: plan.employeeId, ...row })),
    ) satisfies Prisma.InputJsonValue;
  return { removed: signed('removed'), added: signed('added') };
}

function rowsOf(pair: SwapPair, ...rest: [(typeof SWAP_SIDES)[number], { from: string; to: string }]) {
  const { removed, added } = swapRows(pair, ...rest);
  return {
    ids: removed.map(({ id }) => id),
    removed: removed.map(
      ({ shift, from, to }): SwapRow => ({
        shiftId: shift.id,
        branchId: shift.branchId,
        from,
        to,
      }),
    ),
    added,
  };
}
