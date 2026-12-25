/**
 * Classroom demonstration: behave like a dishonest database owner and move a
 * recorded check-in, then let the ledger expose it. Demo databases only.
 *
 *   node scripts/demo-tamper.mjs [--minutes 43] [--employee SM-007]
 *   node scripts/demo-tamper.mjs --rewrite [--employee SM-007]
 *   node scripts/demo-tamper.mjs --restore
 *
 * --rewrite also recomputes every later hash, so the chain looks intact: only a
 * receipt kept outside, or a phone that saw the register before, reveals it.
 */
import { createHash } from 'node:crypto';
import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'db', 'postgres']);
/** The seeded organization: no other company's rows are ever touched. */
const DEMO_ORGANIZATION_ID = '00000000-0000-0000-0000-000000000001';
const DEFAULT_MINUTES = 43;
const MAX_MINUTES = 24 * 60;
const USAGE =
  'usage: demo-tamper.mjs [--rewrite] [--minutes N] [--employee NUMBER] | --restore';
/** Line of the ledger payload that holds the time of the punch. */
const TIME_LINE = 8;

config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), '..', '.env'),
  quiet: true,
});

/** Return the demo database URL, or refuse to continue. */
function requireDemoDatabase() {
  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refused: ALLOW_DEMO_SEED must be true.');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refused: NODE_ENV is production.');
  }
  const value = process.env.DEMO_DATABASE_URL || process.env.DATABASE_URL;
  if (!value) throw new Error('DEMO_DATABASE_URL is required.');
  const url = URL.canParse(value) ? new URL(value) : null;
  // A "host" parameter would override the host that is checked here.
  if (!url || !LOCAL_HOSTS.has(url.hostname) || url.searchParams.has('host')) {
    throw new Error('Refused: the database is not local.');
  }
  return value;
}

function readArguments(args) {
  if (args.length === 1 && args[0] === '--restore') return { restore: true };
  const rewriteChain = args[0] === '--rewrite';
  if (rewriteChain) args = args.slice(1);
  const values = { '--minutes': String(DEFAULT_MINUTES), '--employee': '' };
  for (let index = 0; index < args.length; index += 2) {
    const value = args[index + 1];
    if (!Object.hasOwn(values, args[index]) || !value) throw new Error(USAGE);
    values[args[index]] = value;
  }
  const minutes = Number(values['--minutes']);
  if (
    !Number.isInteger(minutes) ||
    minutes === 0 ||
    Math.abs(minutes) > MAX_MINUTES
  ) {
    throw new Error(USAGE);
  }
  return { restore: false, rewriteChain, minutes, employee: values['--employee'] };
}

function display(date) {
  const time = new Intl.DateTimeFormat('fr-DZ', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Africa/Algiers',
  }).format(date);
  return `${time} (${date.toISOString()})`;
}

/** Check-ins with their first recorded time, kept aside when the chain is rewritten. */
function readCheckIns(tx) {
  return tx.$queryRaw`
    SELECT e.id, l.seq, p.employee_number AS "employeeNumber",
      e.occurred_at AS live,
      COALESCE(o.occurred_at, split_part(l.payload, E'\n', 9)::timestamp(3)) AS recorded
    FROM attendance_events e
    JOIN attendance_ledger l ON l.event_id = e.id
    JOIN employees p ON p.id = e."employeeId"
    LEFT JOIN demo_fraud.original o ON o.event_id = e.id
    WHERE e.type = 'check_in' AND e."organizationId" = ${DEMO_ORGANIZATION_ID}::uuid
    ORDER BY e.occurred_at DESC, l.seq DESC`;
}

const isMoved = (row) => row.live.getTime() !== row.recorded.getTime();

/** Pick the rows to write, with their new time. */
function planChanges(rows, { restore, minutes, employee }) {
  if (restore) {
    return rows.filter(isMoved).map((row) => ({ ...row, next: row.recorded }));
  }
  const target = rows.find(
    (row) => !isMoved(row) && (!employee || row.employeeNumber === employee),
  );
  if (!target) throw new Error('No untouched check-in found. Seed the demo.');
  const next = new Date(target.live.getTime() + minutes * 60_000);
  return [{ ...target, next }];
}

/** Recompute the demo company's whole chain from the current punches. */
async function recomputeChain(tx) {
  await tx.$executeRaw`ALTER TABLE attendance_ledger DISABLE TRIGGER USER`;
  const rows = await tx.$queryRaw`
    SELECT l.id, l.payload, l.hash, e.occurred_at AS live
    FROM attendance_ledger l JOIN attendance_events e ON e.id = l.event_id
    WHERE l.organization_id = ${DEMO_ORGANIZATION_ID}::uuid ORDER BY l.seq`;
  let previous = '0'.repeat(64);
  for (const { id, payload, hash, live } of rows) {
    const lines = payload.split('\n');
    lines[TIME_LINE] = live.toISOString();
    const text = lines.join('\n');
    const next = createHash('sha256').update(`${previous}\n${text}`).digest('hex');
    if (next !== hash) {
      await tx.$executeRaw`UPDATE attendance_ledger
        SET payload = ${text}, prev_hash = ${previous}, hash = ${next} WHERE id = ${id}::uuid`;
    }
    previous = next;
  }
  await tx.$executeRaw`ALTER TABLE attendance_ledger ENABLE TRIGGER USER`;
}

/** The guard is off only inside this transaction; a failure turns it back on. */
async function rewrite(prisma, options) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`CREATE SCHEMA IF NOT EXISTS demo_fraud`;
    await tx.$executeRaw`CREATE TABLE IF NOT EXISTS demo_fraud.original
      (event_id UUID PRIMARY KEY, occurred_at TIMESTAMP(3) NOT NULL)`;
    await tx.$executeRaw`ALTER TABLE attendance_events DISABLE TRIGGER attendance_events_immutable`;
    const changes = planChanges(await readCheckIns(tx), options);
    for (const { id, next, recorded } of changes) {
      if (options.rewriteChain) {
        await tx.$executeRaw`INSERT INTO demo_fraud.original
          VALUES (${id}::uuid, ${recorded.toISOString()}::timestamp) ON CONFLICT DO NOTHING`;
      }
      await tx.$executeRaw`UPDATE attendance_events SET occurred_at = ${next.toISOString()}::timestamp WHERE id = ${id}::uuid`;
    }
    await tx.$executeRaw`ALTER TABLE attendance_events ENABLE TRIGGER attendance_events_immutable`;
    if (options.restore || options.rewriteChain) await recomputeChain(tx);
    if (options.restore) await tx.$executeRaw`DROP SCHEMA demo_fraud CASCADE`;
    return changes;
  });
}

async function main() {
  const options = readArguments(process.argv.slice(2));
  const prisma = new PrismaClient({ datasourceUrl: requireDemoDatabase() });
  try {
    const changes = await rewrite(prisma, options);
    for (const { id, seq, live, next } of changes) {
      process.stdout.write(
        `Event ${id} (ledger entry ${seq})\n  before: ${display(live)}\n  after:  ${display(next)}\n`,
      );
    }
    process.stdout.write(
      options.restore
        ? `${changes.length} check-in(s) restored.\n`
        : options.rewriteChain
          ? 'The whole chain was recomputed: the ledger page says it is valid.\nNow open Nawba on a phone that saw the register before.\n'
          : 'The database was changed silently. Now open /ledger and verify the chain.\nUndo with: node scripts/demo-tamper.mjs --restore\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
