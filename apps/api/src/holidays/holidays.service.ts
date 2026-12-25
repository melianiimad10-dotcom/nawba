import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AddedHolidaysDto, AddHolidaysInput, HolidayDto } from '@nawba/shared';
import { auditActor } from '../audit/audit.service';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { refreshStoredDays } from './stored-days';

const MONTH_LENGTH = 7;
/** A whole year may be entered at once, with the days already stored. */
const TRANSACTION = { timeout: 20_000 };
const FIELDS = { id: true, date: true, name: true } as const;

const toDto = (day: { id: string; date: Date; name: string }): HolidayDto => ({
  id: day.id,
  date: day.date.toISOString().slice(0, 10),
  name: day.name,
});

function auditOf(action: 'added' | 'removed', user: AuthUser, { id, date, name }: HolidayDto) {
  return {
    organizationId: user.organizationId,
    ...auditActor(user),
    action: `holiday.${action}`,
    entityType: 'public_holiday',
    entityId: id,
    [action === 'added' ? 'after' : 'before']: { date, name },
  };
}

/** The public holidays of one organization. Attendance and fairness read them. */
@Injectable()
export class HolidaysService {
  constructor(private readonly prisma: PrismaService) {}

  async list(year: number, user: AuthUser): Promise<HolidayDto[]> {
    const days = await this.prisma.publicHoliday.findMany({
      where: {
        organizationId: user.organizationId,
        date: { gte: new Date(`${year}-01-01`), lte: new Date(`${year}-12-31`) },
      },
      orderBy: { date: 'asc' },
      select: FIELDS,
    });
    return days.map(toDto);
  }

  /** Adds every day or none, and says which months already have issued payslips. */
  async add({ days }: AddHolidaysInput, user: AuthUser): Promise<AddedHolidaysDto> {
    const { organizationId, userId } = user;
    // Same order everywhere: two requests cannot block each other.
    const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.publicHoliday.createManyAndReturn({
          data: sorted.map(({ date, name }) => ({
            organizationId,
            date: new Date(date),
            name,
            createdByUserId: userId,
          })),
          select: FIELDS,
        });
        const added = created.map(toDto);
        await tx.auditLog.createMany({
          data: added.map((day) => auditOf('added', user, day)),
        });
        for (const { date } of added) await refreshStoredDays(tx, organizationId, date);
        const issuedMonths = await this.issuedMonths(tx, organizationId, added);
        return { added, issuedMonths };
      }, TRANSACTION);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This date is already a public holiday');
      }
      throw error;
    }
  }

  /**
   * People without a punch on that day become absent again. Once a payslip of
   * the month is approved, its figures were checked with the holiday: refused.
   */
  async remove(id: string, user: AuthUser): Promise<{ removed: true }> {
    const { organizationId } = user;
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.publicHoliday.findFirst({
        where: { id, organizationId },
        select: FIELDS,
      });
      if (!found) throw new NotFoundException('Public holiday not found');
      const day = toDto(found);
      if ((await this.issuedMonths(tx, organizationId, [day])).length > 0) {
        throw new ConflictException('Payslips of this month are already approved');
      }
      const { count } = await tx.publicHoliday.deleteMany({ where: { id, organizationId } });
      if (count === 0) throw new NotFoundException('Public holiday not found');
      await tx.auditLog.create({ data: auditOf('removed', user, day) });
      await refreshStoredDays(tx, organizationId, day.date);
      return { removed: true };
    }, TRANSACTION);
  }

  /** Months of these days with at least one approved or paid payslip. */
  private async issuedMonths(
    tx: Prisma.TransactionClient,
    organizationId: string,
    days: HolidayDto[],
  ): Promise<string[]> {
    const slips = await tx.payrollSlip.findMany({
      where: {
        organizationId,
        month: { in: days.map(({ date }) => date.slice(0, MONTH_LENGTH)) },
        status: { in: ['approved', 'paid'] },
      },
      distinct: ['month'],
      orderBy: { month: 'asc' },
      select: { month: true },
    });
    return slips.map(({ month }) => month);
  }
}
