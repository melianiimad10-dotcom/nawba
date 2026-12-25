import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  addRotaDays,
  datePoints,
  isWorkable,
  planRota,
  type ApplyRotaInput,
  type RotaPreviewDto,
  type RotaRequest,
} from '@nawba/shared';
import { auditActor } from '../audit/audit.service';
import { byEmployee } from '../attendance/attendance-period';
import { holidayDates } from '../attendance/attendance.holidays';
import { todayInTimeZone } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { FairnessService } from './fairness.service';
import { requireShiftBranch } from './shifts.access';
import { toDate, toIsoDate } from './shifts.records';

const WEEK_DAYS = 7;
const MAX_DAYS_AHEAD = 90;

/** Proposes a fair rota, then writes it as ordinary weekly assignments. */
@Injectable()
export class RotaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fairness: FairnessService,
  ) {}

  async preview(input: RotaRequest, user: AuthUser): Promise<RotaPreviewDto> {
    await requireShiftBranch(this.prisma, input.branchId, user.organizationId, user);
    return this.build(this.prisma, input, user.organizationId);
  }

  /** Computes the plan again and refuses it if it is not the one that was read. */
  async apply(input: ApplyRotaInput, user: AuthUser): Promise<{ created: number }> {
    const { organizationId } = user;
    await requireShiftBranch(this.prisma, input.branchId, organizationId, user);
    return this.prisma.$transaction(async (tx) => {
      // Two managers applying together must not both see free weeks.
      await tx.$queryRaw`SELECT id FROM branches WHERE id = ${input.branchId}::uuid FOR UPDATE`;
      const { digest, plan } = await this.build(tx, input, organizationId);
      if (digest !== input.digest) {
        throw new ConflictException('The plan changed since it was shown');
      }
      const rows = plan.weeks.flatMap((week) =>
        week.assignments.map(({ employeeId, shiftId }) => ({
          organizationId,
          branchId: input.branchId,
          employeeId,
          shiftId,
          effectiveFrom: toDate(week.from),
          effectiveTo: toDate(week.to),
        })),
      );
      if (rows.length === 0) throw new BadRequestException('The plan is empty');
      const { count } = await tx.shiftAssignment.createMany({ data: rows });
      await tx.auditLog.create({
        data: {
          organizationId,
          branchId: input.branchId,
          ...auditActor(user),
          action: 'shift.rota_applied',
          entityType: 'branch',
          entityId: input.branchId,
          after: {
            digest,
            from: input.from,
            weeks: input.weeks,
            needs: input.needs,
            created: count,
          },
        },
      });
      return { created: count };
    });
  }

  private async build(
    db: Prisma.TransactionClient,
    input: RotaRequest,
    organizationId: string,
  ): Promise<RotaPreviewDto> {
    const to = addRotaDays(input.from, input.weeks * WEEK_DAYS - 1);
    const { timezone } = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const today = todayInTimeZone(timezone);
    if (input.from <= today || input.from > addRotaDays(today, MAX_DAYS_AHEAD)) {
      throw new BadRequestException('The rota must start within 90 days');
    }
    const shiftIds = input.needs.map(({ shiftId }) => shiftId);
    const [shifts, burden, holidays] = await Promise.all([
      db.shift.findMany({
        where: { organizationId, branchId: input.branchId },
        orderBy: { id: 'asc' },
      }),
      this.fairness.count(db, organizationId, input.branchId),
      holidayDates(db, organizationId, today, to),
    ]);
    for (const id of shiftIds) {
      const shift = shifts.find((item) => item.id === id);
      const lasts = shift && (toIsoDate(shift.effectiveTo) ?? to) >= to;
      if (!shift || !lasts || (toIsoDate(shift.effectiveFrom) ?? '') > input.from) {
        throw new BadRequestException('A shift does not cover the whole period');
      }
      if (!isWorkable(shift)) {
        throw new BadRequestException('A shift leaves no legal rest');
      }
    }

    const ids = burden.rows.map(({ employeeId }) => employeeId);
    const [assignments, leaves] = await Promise.all([
      db.shiftAssignment.findMany({
        where: {
          organizationId,
          employeeId: { in: ids },
          effectiveFrom: { lte: toDate(to) },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: toDate(today) } }],
        },
        orderBy: { effectiveFrom: 'desc' },
      }),
      db.leaveRequest.findMany({
        where: {
          organizationId,
          employeeId: { in: ids },
          status: 'approved',
          startDate: { lte: toDate(to) },
          endDate: { gte: toDate(input.from) },
        },
        orderBy: { id: 'asc' },
      }),
    ]);
    const planned = byEmployee(assignments);
    const absences = byEmployee(leaves);
    // The latest start wins, so only a change inside the period is in the way.
    const changes = (id: string) =>
      (planned.get(id) ?? []).some(
        ({ effectiveFrom, effectiveTo }) =>
          effectiveFrom >= toDate(input.from) ||
          (effectiveTo !== null &&
            effectiveTo >= toDate(input.from) &&
            effectiveTo < toDate(to)),
      );
    const shiftOn = (id: string, date: string) => {
      const day = toDate(date);
      const current = (planned.get(id) ?? []).find(
        ({ effectiveFrom, effectiveTo }) =>
          effectiveFrom <= day && (!effectiveTo || effectiveTo >= day),
      );
      return shifts.find(({ id: shiftId }) => shiftId === current?.shiftId);
    };
    // Weeks already planned but not worked yet count too.
    const waitingPoints = (id: string) => {
      let points = 0;
      for (let date = today; date < input.from; date = addRotaDays(date, 1)) {
        const shift = shiftOn(id, date);
        if (shift) points += datePoints(shift, date, holidays);
      }
      return points;
    };
    const people = burden.rows.map((row) => ({
      id: row.employeeId,
      name: row.employeeName,
      number: row.employeeNumber,
    }));
    const free = burden.rows.filter(({ employeeId }) => !changes(employeeId));
    const plan = planRota({
      from: input.from,
      weeks: input.weeks,
      needs: input.needs,
      holidays,
      shifts: shifts.map(({ id, startMinute, endMinute, workingDays }) => ({
        id,
        startMinute,
        endMinute,
        workingDays,
      })),
      employees: free.map(({ employeeId, points }) => ({
        id: employeeId,
        points: points + waitingPoints(employeeId),
        usualShiftId: shiftOn(employeeId, input.from)?.id ?? null,
        previousShiftId: shiftOn(employeeId, addRotaDays(input.from, -1))?.id ?? null,
        leaves: (absences.get(employeeId) ?? []).map(({ startDate, endDate }) => ({
          from: startDate.toISOString().slice(0, 10),
          to: endDate.toISOString().slice(0, 10),
        })),
      })),
    });
    const included = new Set(free.map(({ employeeId }) => employeeId));
    return {
      digest: createHash('sha256')
        .update(JSON.stringify([input.branchId, plan]))
        .digest('hex'),
      plan,
      employees: people.filter(({ id }) => included.has(id)),
      excluded: people.filter(({ id }) => !included.has(id)),
    };
  }
}
