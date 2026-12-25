import { Prisma, type PrismaClient } from '@prisma/client';

/** Every trigger that protects or feeds the ledger. */
const GUARDS = [
  Prisma.sql`"attendance_events" ENABLE TRIGGER attendance_events_immutable`,
  Prisma.sql`"attendance_events" ENABLE TRIGGER zz_attendance_ledger_append`,
  Prisma.sql`"attendance_ledger" ENABLE TRIGGER attendance_ledger_immutable`,
];

const alter = (guard: Prisma.Sql) => Prisma.sql`ALTER TABLE ${guard}`;
const disabled = (guard: Prisma.Sql) =>
  Prisma.raw(guard.sql.replace('ENABLE', 'DISABLE'));

/**
 * Act as the database owner: run statements with every guard off, then on
 * again, in one transaction. A failure therefore restores the guards.
 */
export function bypassLedgerTriggers(
  prisma: PrismaClient,
  statements: Prisma.Sql[],
) {
  return prisma.$transaction(
    [
      ...GUARDS.map(disabled).map(alter),
      ...statements,
      ...GUARDS.map(alter),
    ].map((statement) => prisma.$executeRaw(statement)),
  );
}
