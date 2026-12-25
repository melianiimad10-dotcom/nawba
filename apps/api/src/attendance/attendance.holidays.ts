import type { Prisma } from '@prisma/client';

/** Public holidays of one organization between two dates, both included. */
export async function holidayDates(
  db: Pick<Prisma.TransactionClient, 'publicHoliday'>,
  organizationId: string,
  from: string,
  to: string,
): Promise<Set<string>> {
  const days = await db.publicHoliday.findMany({
    where: { organizationId, date: { gte: new Date(from), lte: new Date(to) } },
    select: { date: true },
  });
  return new Set(days.map(({ date }) => date.toISOString().slice(0, 10)));
}
