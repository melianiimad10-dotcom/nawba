import { Prisma } from '@prisma/client';
import type { LedgerIssue, LedgerVerification } from '@nawba/shared';
import type { PrismaService } from '../prisma/prisma.service';
import {
  buildLedgerPayload,
  diffLedgerPayloads,
  GENESIS_HASH,
  isLedgerRowIntact,
  type LedgerEvent,
  type LedgerRow,
} from './ledger.format';

const BATCH_SIZE = 1000;
const MAX_LISTED_ISSUES = 50;
const VERIFY_TIMEOUT_MS = 120_000;

type Db = Prisma.TransactionClient;
type ChainRow = LedgerRow & { backfilled: boolean };
type FoundIssue = Omit<LedgerIssue, 'employeeName'> & {
  employeeId: string | null;
};

/** Keeps the first issues for display and the exact total. */
class IssueList {
  readonly listed: FoundIssue[] = [];
  count = 0;

  add(issue: FoundIssue): void {
    this.count += 1;
    if (this.listed.length < MAX_LISTED_ISSUES) this.listed.push(issue);
  }

  /** Add a run of missing entries without looping over a forged huge gap. */
  addMissing(from: number, to: number): void {
    const room = MAX_LISTED_ISSUES - this.listed.length;
    const listedUntil = Math.min(to, from + room - 1);
    for (let seq = from; seq <= listedUntil; seq += 1) {
      this.listed.push({
        kind: 'entry_missing',
        seq,
        eventId: null,
        employeeId: null,
        changes: [],
      });
    }
    this.count += to - from + 1;
  }
}

/** What the walk remembers between two entries. */
interface ChainState {
  nextSeq: number;
  /** Null after a gap: the previous hash is then unknown. */
  prevHash: string | null;
  head: LedgerVerification['head'];
  entries: number;
  backfilled: number;
}

function issueFor(
  kind: LedgerIssue['kind'],
  row: LedgerRow,
  changes: LedgerIssue['changes'] = [],
): FoundIssue {
  const { seq, eventId, employeeId } = row;
  return { kind, seq, eventId, employeeId, changes };
}

/** Check that the entry follows the previous one, then move forward. */
function checkLink(row: ChainRow, state: ChainState, issues: IssueList): void {
  if (row.seq > state.nextSeq) {
    issues.addMissing(state.nextSeq, row.seq - 1);
    state.prevHash = null;
  }
  if (state.prevHash !== null && row.prevHash !== state.prevHash) {
    issues.add(issueFor('chain_broken', row));
  }
  state.nextSeq = Math.max(state.nextSeq, row.seq + 1);
  state.prevHash = row.hash;
  state.head = { seq: row.seq, hash: row.hash };
  state.entries += 1;
  if (row.backfilled) state.backfilled += 1;
}

/** Compare the entry with itself and with the live event it describes. */
function checkContent(
  row: ChainRow,
  event: LedgerEvent | undefined,
  issues: IssueList,
): void {
  const changes = event
    ? diffLedgerPayloads(row.payload, buildLedgerPayload(event, row.seq))
    : [];
  if (!isLedgerRowIntact(row)) {
    issues.add(issueFor('entry_modified', row, changes));
  } else if (changes.length > 0) {
    issues.add(issueFor('event_modified', row, changes));
  }
  if (!event) issues.add(issueFor('event_deleted', row));
}

async function walkChain(
  db: Db,
  organizationId: string,
  issues: IssueList,
): Promise<ChainState> {
  const state: ChainState = {
    nextSeq: 1,
    prevHash: GENESIS_HASH,
    head: null,
    entries: 0,
    backfilled: 0,
  };
  let rows: ChainRow[];
  let after: number | undefined;
  do {
    rows = await db.attendanceLedger.findMany({
      where: {
        organizationId,
        ...(after === undefined ? {} : { seq: { gt: after } }),
      },
      orderBy: { seq: 'asc' },
      take: BATCH_SIZE,
    });
    const events = await db.attendanceEvent.findMany({
      where: { organizationId, id: { in: rows.map((row) => row.eventId) } },
    });
    const eventsById = new Map(events.map((event) => [event.id, event]));
    for (const row of rows) {
      checkLink(row, state, issues);
      checkContent(row, eventsById.get(row.eventId), issues);
    }
    after = rows.at(-1)?.seq;
  } while (rows.length === BATCH_SIZE);
  return state;
}

/** Find events inserted while the trigger was off, or whose entry was removed. */
async function findUnrecordedEvents(
  db: Db,
  organizationId: string,
  issues: IssueList,
): Promise<void> {
  const unrecorded = Prisma.sql`
    FROM attendance_events e
    WHERE e."organizationId" = ${organizationId}::uuid
      AND NOT EXISTS (
        SELECT 1 FROM attendance_ledger l
        WHERE l.event_id = e.id AND l.organization_id = e."organizationId"
      )`;
  const [{ total }] = await db.$queryRaw<{ total: number }[]>(
    Prisma.sql`SELECT count(*)::int AS total ${unrecorded}`,
  );
  if (total === 0) return;

  const events = await db.$queryRaw<{ id: string; employeeId: string }[]>(
    Prisma.sql`SELECT e.id, e."employeeId" ${unrecorded}
      ORDER BY e.created_at, e.id LIMIT ${MAX_LISTED_ISSUES}`,
  );
  for (const event of events) {
    issues.add({
      kind: 'event_unrecorded',
      seq: null,
      eventId: event.id,
      employeeId: event.employeeId,
      changes: [],
    });
  }
  issues.count += total - events.length;
}

async function withEmployeeNames(
  db: Db,
  organizationId: string,
  issues: FoundIssue[],
): Promise<LedgerIssue[]> {
  const ids = issues.flatMap((issue) => issue.employeeId ?? []);
  const employees = await db.employee.findMany({
    where: { organizationId, id: { in: [...new Set(ids)] } },
    select: { id: true, fullName: true },
  });
  const names = new Map(employees.map((row) => [row.id, row.fullName]));
  return issues.map(({ employeeId, ...issue }) => ({
    ...issue,
    employeeName: (employeeId && names.get(employeeId)) ?? null,
  }));
}

/**
 * Read one organization's whole chain and compare it with the live events.
 * A single snapshot is used, so a check-in made meanwhile is not mistaken for
 * an anomaly. Any read failure is thrown: it is never reported as a success.
 */
export async function verifyLedger(
  prisma: PrismaService,
  organizationId: string,
): Promise<LedgerVerification> {
  return prisma.$transaction(
    async (db) => {
      const issues = new IssueList();
      const state = await walkChain(db, organizationId, issues);
      await findUnrecordedEvents(db, organizationId, issues);
      return {
        ok: issues.count === 0,
        checkedAt: new Date().toISOString(),
        entries: state.entries,
        backfilled: state.backfilled,
        head: state.head,
        issueCount: issues.count,
        issues: await withEmployeeNames(db, organizationId, issues.listed),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: VERIFY_TIMEOUT_MS,
    },
  );
}
