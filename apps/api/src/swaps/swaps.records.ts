import type { Prisma } from '@prisma/client';
import {
  addRotaDays,
  ROTA_RULES,
  sameSwapDays,
  swapDays,
  swapProblems,
  type SwapDay,
  type SwapPair,
  type SwapPeriod,
  type SwapPerson,
  type SwapProblem,
} from '@nawba/shared';
import { byEmployee } from '../attendance/attendance-period';
import { toDate, toIsoDate } from '../shifts/shifts.records';

export type Db = Prisma.TransactionClient;

export const SWAP_INCLUDE = {
  branch: { select: { name: true } },
  requester: { select: { fullName: true } },
  colleague: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.ShiftSwapInclude;

export type SwapRecord = Prisma.ShiftSwapGetPayload<{ include: typeof SWAP_INCLUDE }>;

export const OPEN_STATUSES = ['waiting_colleague', 'waiting_manager'] as const;

export const isOpen = (status: SwapRecord['status']) =>
  status === 'waiting_colleague' || status === 'waiting_manager';

export interface LoadedPerson extends SwapPerson {
  name: string;
  /** Null when the person is not active any more. */
  branchId: string | null;
}

export const day = (value: Date) => value.toISOString().slice(0, 10);

export const swapPeriod = (swap: { fromDate: Date; toDate: Date }): SwapPeriod => ({
  from: day(swap.fromDate),
  to: day(swap.toDate),
});

/**
 * Shifts and approved leave around a period. Later assignments are all read:
 * one of them may hide the shift that comes back after the exchange.
 */
export async function loadPeople(
  db: Db,
  organizationId: string,
  employeeIds: string[],
  period: SwapPeriod,
): Promise<Map<string, LoadedPerson>> {
  const first = toDate(addRotaDays(period.from, -ROTA_RULES.maxConsecutiveDays));
  const last = toDate(addRotaDays(period.to, ROTA_RULES.maxConsecutiveDays));
  const mine = { organizationId, employeeId: { in: employeeIds } };
  const [employees, assignments, leaves] = await Promise.all([
    db.employee.findMany({
      where: { organizationId, id: { in: employeeIds } },
      select: { id: true, fullName: true, branchId: true, status: true },
    }),
    db.shiftAssignment.findMany({
      where: { ...mine, OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }] },
      include: { shift: true },
      orderBy: { id: 'asc' },
    }),
    db.leaveRequest.findMany({
      where: {
        ...mine,
        status: 'approved',
        startDate: { lte: last },
        endDate: { gte: first },
      },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
  ]);
  const planned = byEmployee(assignments);
  const absences = byEmployee(leaves);
  return new Map(
    employees.map(({ id, fullName, branchId, status }) => [
      id,
      {
        name: fullName,
        branchId: status === 'active' ? branchId : null,
        assignments: (planned.get(id) ?? []).map((item) => ({
          id: item.id,
          from: day(item.effectiveFrom),
          to: toIsoDate(item.effectiveTo),
          shift: item.shift,
        })),
        leaves: (absences.get(id) ?? []).map(({ startDate, endDate }) => ({
          from: day(startDate),
          to: day(endDate),
        })),
      },
    ]),
  );
}

/** Shifts written down when each swap was asked. */
export async function agreedDays(db: Db, swapIds: string[]): Promise<Map<string, SwapDay[]>> {
  const rows = await db.auditLog.findMany({
    where: {
      entityType: 'shift_swap',
      entityId: { in: swapIds },
      action: 'swap.requested',
    },
    select: { entityId: true, after: true },
  });
  return new Map(
    rows.map(({ entityId, after }) => [
      entityId ?? '',
      (after as unknown as { days: SwapDay[] }).days,
    ]),
  );
}

/** Reads the exchange as things are now, and lists what forbids it. */
export function checkSwap(
  people: Map<string, LoadedPerson>,
  swap: { requesterId: string; colleagueId: string; branchId: string },
  period: SwapPeriod,
  today: string,
  agreed?: SwapDay[],
): { pair: SwapPair | null; days: SwapDay[]; problems: SwapProblem[] } {
  const global = (kind: SwapProblem['kind']): SwapProblem[] =>
    [{ kind, side: null, date: null }];
  const requester = people.get(swap.requesterId);
  const colleague = people.get(swap.colleagueId);
  if (requester?.branchId !== swap.branchId || colleague?.branchId !== swap.branchId) {
    return { pair: null, days: [], problems: global('gone') };
  }
  const pair = { requester, colleague };
  const days = swapDays(pair, period);
  if (period.from <= today) return { pair, days, problems: global('started') };
  if (agreed && !sameSwapDays(agreed, days)) {
    return { pair, days, problems: global('changed') };
  }
  return { pair, days, problems: swapProblems(pair, period, swap.branchId) };
}
