import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  addRotaDays,
  ROTA_RULES,
  simulateStaffing,
  STAFFING_MAX_DAYS_AHEAD,
  type FairnessRow,
  type StaffingDto,
  type StaffingPerson,
  type StaffingPlan,
  type StaffingRequest,
  type StaffingShift,
} from '@nawba/shared';
import { byEmployee } from '../attendance/attendance-period';
import { todayInTimeZone } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { FairnessService } from '../shifts/fairness.service';
import { requireShiftBranch } from '../shifts/shifts.access';
import { toDate, toIsoDate } from '../shifts/shifts.records';

type Database = Prisma.TransactionClient;
interface Period {
  from: string;
  to: string;
}

const SHIFT_FIELDS = {
  id: true,
  name: true,
  branchId: true,
  startMinute: true,
  endMinute: true,
  workingDays: true,
} satisfies Prisma.ShiftSelect;

/** Answers "what if these people were away?" without writing anything. */
@Injectable()
export class StaffingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fairness: FairnessService,
  ) {}

  async simulate(input: StaffingRequest, user: AuthUser): Promise<StaffingDto> {
    const { organizationId } = user;
    await requireShiftBranch(this.prisma, input.branchId, organizationId, user);
    return this.prisma.$transaction(
      async (tx) => {
        // PostgreSQL itself refuses any write until the end of the transaction.
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        return this.read(tx, input, organizationId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async read(
    db: Database,
    input: StaffingRequest,
    organizationId: string,
  ): Promise<StaffingDto> {
    const { branchId, from, days, absentIds, minimums, staffHolidays } = input;
    await requireNearDate(db, organizationId, from);
    const period = { from, to: addRotaDays(from, days - 1) };
    const shifts = await loadShifts(db, organizationId, branchId);
    const { rows } = await this.fairness.count(db, organizationId, branchId);
    // The same answer for an unknown record and for one of another branch.
    requireKnown(absentIds, rows.map(({ employeeId }) => employeeId), 'person');
    requireKnown(minimums.map(({ shiftId }) => shiftId), shifts.map(({ id }) => id), 'shift');
    const plan = simulateStaffing({
      from,
      days,
      absentIds,
      minimums,
      staffHolidays,
      shifts,
      people: await loadPeople(db, organizationId, rows, period),
      holidays: await loadHolidays(db, organizationId, period),
    });
    return toStaffingDto(plan, shifts, rows);
  }
}

async function requireNearDate(db: Database, organizationId: string, from: string) {
  const { timezone } = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const today = todayInTimeZone(timezone);
  if (from < today || from > addRotaDays(today, STAFFING_MAX_DAYS_AHEAD)) {
    throw new BadRequestException('The first day must be within 90 days');
  }
}

function requireKnown(ids: string[], known: string[], label: string) {
  const all = new Set(known);
  if (ids.some((id) => !all.has(id))) {
    throw new BadRequestException(`A ${label} does not belong to this branch`);
  }
}

async function loadShifts(
  db: Database,
  organizationId: string,
  branchId: string,
): Promise<StaffingShift[]> {
  const rows = await db.shift.findMany({
    where: { organizationId, branchId },
    select: { ...SHIFT_FIELDS, effectiveFrom: true, effectiveTo: true },
    orderBy: [{ startMinute: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
  return rows.map(({ effectiveFrom, effectiveTo, ...shift }) => ({
    ...shift,
    from: effectiveFrom.toISOString().slice(0, 10),
    to: toIsoDate(effectiveTo),
  }));
}

/** Assignments and approved leave, with the days around that count for rest. */
async function loadPeople(
  db: Database,
  organizationId: string,
  rows: FairnessRow[],
  { from, to }: Period,
): Promise<StaffingPerson[]> {
  const ids = rows.map(({ employeeId }) => employeeId);
  const first = toDate(addRotaDays(from, -ROTA_RULES.maxConsecutiveDays));
  const last = toDate(addRotaDays(to, ROTA_RULES.maxConsecutiveDays));
  const scope = { organizationId, employeeId: { in: ids } };
  const employees = await db.employee.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, startDate: true },
  });
  const assignments = byEmployee(
    await db.shiftAssignment.findMany({
      where: {
        ...scope,
        effectiveFrom: { lte: last },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: first } }],
      },
      select: {
        id: true,
        employeeId: true,
        effectiveFrom: true,
        effectiveTo: true,
        shift: { select: SHIFT_FIELDS },
      },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'asc' }],
    }),
  );
  // Dates only: neither the type of leave nor its reason is read.
  const leaves = byEmployee(
    await db.leaveRequest.findMany({
      where: {
        ...scope,
        status: 'approved',
        startDate: { lte: last },
        endDate: { gte: first },
      },
      select: { employeeId: true, startDate: true, endDate: true },
    }),
  );
  const points = new Map(rows.map((row) => [row.employeeId, row.points]));
  return employees.map(({ id, startDate }) => ({
    id,
    points: points.get(id) ?? 0,
    startDate: startDate.toISOString().slice(0, 10),
    assignments: (assignments.get(id) ?? []).map((row) => ({
      id: row.id,
      from: row.effectiveFrom.toISOString().slice(0, 10),
      to: toIsoDate(row.effectiveTo),
      shift: row.shift,
    })),
    leaves: (leaves.get(id) ?? []).map((leave) => ({
      from: leave.startDate.toISOString().slice(0, 10),
      to: leave.endDate.toISOString().slice(0, 10),
    })),
  }));
}

async function loadHolidays(db: Database, organizationId: string, { from, to }: Period) {
  const rows = await db.publicHoliday.findMany({
    where: { organizationId, date: { gte: toDate(from), lte: toDate(to) } },
    select: { date: true, name: true },
    orderBy: { date: 'asc' },
  });
  return rows.map(({ date, name }) => ({ date: date.toISOString().slice(0, 10), name }));
}

/** Adds the names of the people and shifts that appear in the result. */
function toStaffingDto(
  plan: StaffingPlan,
  shifts: StaffingShift[],
  rows: FairnessRow[],
): StaffingDto {
  const named = new Set(
    plan.gaps.flatMap(({ candidates, suggested }) => [
      ...candidates.map(({ employeeId }) => employeeId),
      ...suggested,
    ]),
  );
  const running = new Set(plan.cells.map(({ shiftId }) => shiftId));
  return {
    ...plan,
    shifts: shifts
      .filter(({ id }) => running.has(id))
      .map(({ id, name, startMinute, endMinute }) => ({ id, name, startMinute, endMinute })),
    people: rows
      .filter(({ employeeId }) => named.has(employeeId))
      .map(({ employeeId, employeeName, employeeNumber }) => ({
        id: employeeId,
        name: employeeName,
        number: employeeNumber,
      })),
  };
}
