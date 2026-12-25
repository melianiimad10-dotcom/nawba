import { Injectable, NotFoundException } from '@nestjs/common';
import { uuidSchema } from '@nawba/shared';
import { z } from 'zod';
import { auditScope } from '../audit/audit.service';
import { organizationTimeZone } from '../attendance/attendance.records';
import { todayInTimeZone } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { requireShiftBranch } from '../shifts/shifts.access';
import type { Db } from './roll-call.day';

export const timetableQuerySchema = z.object({ branchId: uuidSchema });
export type TimetableQuery = z.infer<typeof timetableQuerySchema>;
export const timetableSchema = timetableQuerySchema.extend({
  shiftId: uuidSchema,
  /** One group only: its people may have other hours. */
  departmentId: uuidSchema.optional(),
});
export type TimetableInput = z.infer<typeof timetableSchema>;

export interface TimetableDto {
  /** Active people without any shift, now or later: they are never expected. */
  unplanned: { groupId: string | null; people: number }[];
  shifts: { id: string; name: string; startMinute: number; endMinute: number }[];
}

const inEffect = (day: Date) => ({
  effectiveFrom: { lte: day },
  OR: [{ effectiveTo: null }, { effectiveTo: { gte: day } }],
});

/** Gives the usual hours to everybody who has none, as after an enrolment. */
@Injectable()
export class TimetableService {
  constructor(private readonly prisma: PrismaService) {}

  async read({ branchId }: TimetableQuery, user: AuthUser): Promise<TimetableDto> {
    await requireShiftBranch(this.prisma, branchId, user.organizationId, user);
    const day = await this.today(user.organizationId);
    const [people, shifts] = await Promise.all([
      this.unplanned(this.prisma, branchId, user.organizationId, day),
      this.prisma.shift.findMany({
        where: { organizationId: user.organizationId, branchId, ...inEffect(day) },
        select: { id: true, name: true, startMinute: true, endMinute: true },
        orderBy: [{ startMinute: 'asc' }, { name: 'asc' }],
      }),
    ]);
    const counts = new Map<string | null, number>();
    for (const { departmentId } of people) {
      counts.set(departmentId, (counts.get(departmentId) ?? 0) + 1);
    }
    return {
      unplanned: [...counts].map(([groupId, count]) => ({ groupId, people: count })),
      shifts,
    };
  }

  /** Ordinary shift assignments from today on. Existing ones are not touched. */
  async apply(input: TimetableInput, user: AuthUser): Promise<{ assigned: number }> {
    const { organizationId } = user;
    const { branchId, shiftId, departmentId } = input;
    await requireShiftBranch(this.prisma, branchId, organizationId, user);
    const day = await this.today(organizationId);
    return this.prisma.$transaction(
      async (tx) => {
        const key = `roll_call_timetable:${branchId}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
        const shift = await tx.shift.findFirst({
          where: { id: shiftId, organizationId, branchId, ...inEffect(day) },
          select: { effectiveTo: true },
        });
        if (!shift) throw new NotFoundException('Shift not found');
        const people = await this.unplanned(tx, branchId, organizationId, day, departmentId);
        const created = await tx.shiftAssignment.createManyAndReturn({
          data: people.map(({ id }) => ({
            organizationId,
            branchId,
            employeeId: id,
            shiftId,
            effectiveFrom: day,
            effectiveTo: shift.effectiveTo,
          })),
          select: { id: true, employeeId: true },
        });
        await tx.auditLog.createMany({
          data: created.map(({ id, employeeId }) => ({
            ...auditScope(user, organizationId, branchId),
            action: 'shift.assigned',
            entityType: 'shift_assignment',
            entityId: id,
            after: { employeeId, shiftId, effectiveFrom: day.toISOString().slice(0, 10) },
          })),
        });
        return { assigned: created.length };
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
  }

  private async today(organizationId: string): Promise<Date> {
    return new Date(todayInTimeZone(await organizationTimeZone(this.prisma, organizationId)));
  }

  private unplanned(
    db: Db,
    branchId: string,
    organizationId: string,
    day: Date,
    departmentId?: string,
  ) {
    return db.employee.findMany({
      where: {
        organizationId,
        branchId,
        status: 'active',
        ...(departmentId ? { departmentId } : {}),
        shiftAssignments: {
          none: { OR: [{ effectiveTo: null }, { effectiveTo: { gte: day } }] },
        },
      },
      select: { id: true, departmentId: true },
    });
  }
}
