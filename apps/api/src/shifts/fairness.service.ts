import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  addRotaDays,
  balanceNewcomers,
  countBurden,
  ROTA_RULES,
  type FairnessDto,
  type FairnessRow,
  type MyFairnessDto,
} from '@nawba/shared';
import { byEmployee } from '../attendance/attendance-period';
import { holidayDates } from '../attendance/attendance.holidays';
import { dateRangeInTimeZone, todayInTimeZone } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { workedSpans } from './fairness.history';
import { requireShiftBranch } from './shifts.access';

const DAY_MS = 86_400_000;
type Database = Pick<
  Prisma.TransactionClient,
  'organization' | 'employee' | 'attendanceEvent' | 'publicHoliday'
>;

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Who worked nights, weekends and public holidays, counted from the attendance events. */
@Injectable()
export class FairnessService {
  constructor(private readonly prisma: PrismaService) {}

  async forBranch(branchId: string, user: AuthUser): Promise<FairnessDto> {
    const branch = await requireShiftBranch(
      this.prisma,
      branchId,
      user.organizationId,
      user,
    );
    return this.count(this.prisma, user.organizationId, branch.id);
  }

  /** An employee compares themselves with the team, never with a named person. */
  async forSelf(user: AuthUser): Promise<MyFairnessDto> {
    const employee = user.employeeId
      ? await this.prisma.employee.findUnique({ where: { id: user.employeeId } })
      : null;
    if (!employee || employee.organizationId !== user.organizationId) {
      throw new ForbiddenException('Employee account required');
    }
    const { rows, ...period } = await this.count(
      this.prisma,
      employee.organizationId,
      employee.branchId,
    );
    const own = rows.find((row) => row.employeeId === employee.id);
    if (!own) throw new ForbiddenException('Employee is not active');
    const points = rows.map((row) => row.points);
    return {
      ...period,
      nights: own.nights,
      weekendDays: own.weekendDays,
      points: own.points,
      lowest: Math.min(...points),
      highest: Math.max(...points),
      people: rows.length,
    };
  }

  /** The caller has already checked access to the branch. */
  async count(
    db: Database,
    organizationId: string,
    branchId: string,
    now = new Date(),
  ): Promise<FairnessDto> {
    const { timezone } = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const to = addRotaDays(todayInTimeZone(timezone, now), -1);
    const from = addRotaDays(to, 1 - ROTA_RULES.historyDays);
    const employees = await db.employee.findMany({
      where: { organizationId, branchId, status: 'active' },
      select: { id: true, fullName: true, employeeNumber: true, startDate: true },
      orderBy: { employeeNumber: 'asc' },
    });
    const events = await db.attendanceEvent.findMany({
      where: {
        organizationId,
        employeeId: { in: employees.map(({ id }) => id) },
        type: { in: ['check_in', 'check_out'] },
        occurredAt: {
          gte: dateRangeInTimeZone(from, timezone).start,
          // The last night ends the next morning.
          lt: new Date(
            Math.min(
              dateRangeInTimeZone(to, timezone).end.getTime() + DAY_MS / 2,
              now.getTime(),
            ),
          ),
        },
      },
      select: { employeeId: true, type: true, occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    });
    const holidays = await holidayDates(db, organizationId, from, to);
    const punches = byEmployee(events);
    const counted = employees.map((employee) => {
      const burden = countBurden(
        workedSpans(punches.get(employee.id) ?? [], timezone).filter(
          ({ date }) => date >= from && date <= to,
        ),
        holidays,
      );
      const start = employee.startDate.toISOString().slice(0, 10);
      const daysPresent =
        start <= from
          ? ROTA_RULES.historyDays
          : Math.max(0, Math.round((Date.parse(to) - Date.parse(start)) / DAY_MS) + 1);
      return { employee, burden, points: burden.points, daysPresent };
    });
    const balanced = balanceNewcomers(counted, ROTA_RULES.historyDays);
    const rows: FairnessRow[] = counted.map(
      ({ employee, burden, daysPresent }, index) => ({
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeNumber: employee.employeeNumber,
        nights: burden.nights,
        weekendDays: burden.weekendDays,
        points: balanced[index],
        newcomer: daysPresent < ROTA_RULES.historyDays,
      }),
    );
    const sum = rows.reduce((total, row) => total + row.points, 0);
    return { from, to, rows, average: rows.length ? oneDecimal(sum / rows.length) : 0 };
  }
}
