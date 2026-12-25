import { randomBytes, randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service';
import {
  buildLedgerPayload,
  GENESIS_HASH,
  ledgerEntryHash,
  type LedgerEvent,
  type LedgerRow,
} from './ledger.format';
import { LedgerSigner } from './ledger.signer';

export type TestRow = LedgerRow & { backfilled: boolean; createdAt: Date };

/** A valid check-in; every call gets fresh identifiers. */
export function ledgerEvent(overrides: Partial<LedgerEvent> = {}): LedgerEvent {
  return {
    id: randomUUID(),
    organizationId: randomUUID(),
    employeeId: randomUUID(),
    branchId: randomUUID(),
    type: 'check_in',
    source: 'qr',
    occurredAt: new Date('2026-12-20T07:02:03.045Z'),
    createdAt: new Date('2026-12-20T07:02:04.000Z'),
    createdByUserId: null,
    deviceId: null,
    reason: null,
    ...overrides,
  };
}

/** Build the entry the SQL trigger would append. */
export function ledgerRow(
  event: LedgerEvent,
  seq = 1,
  prevHash = GENESIS_HASH,
): TestRow {
  const payload = buildLedgerPayload(event, seq);
  return {
    organizationId: event.organizationId,
    seq,
    eventId: event.id,
    employeeId: event.employeeId,
    payload,
    prevHash,
    hash: ledgerEntryHash(prevHash, payload),
    backfilled: false,
    createdAt: event.createdAt,
  };
}

/** Chain several events of one organization. */
export function ledgerChain(events: LedgerEvent[]): TestRow[] {
  const rows: TestRow[] = [];
  for (const event of events) {
    rows.push(ledgerRow(event, rows.length + 1, rows.at(-1)?.hash));
  }
  return rows;
}

/** A signer with its own random key, unless a secret is given. */
export function testSigner(
  settings: Record<string, string> = {
    LEDGER_SIGNING_KEY: randomBytes(32).toString('hex'),
  },
): LedgerSigner {
  return new LedgerSigner({
    get: (key: string) => settings[key],
    getOrThrow: (key: string) => settings[key],
  } as unknown as ConfigService);
}

interface Where {
  organizationId: string;
  seq?: { gt: number };
  id?: { in: string[] };
}

/** In-memory stand-in for the queries made by verifyLedger. */
export function ledgerDatabase(rows: TestRow[], events: LedgerEvent[]) {
  const recorded = () => new Set(rows.map((row) => row.eventId));
  const unrecorded = () => events.filter((event) => !recorded().has(event.id));
  const db = {
    attendanceLedger: {
      findMany: jest.fn(
        async ({ where, take }: { where: Where; take: number }) =>
          rows
            .filter((row) => row.organizationId === where.organizationId)
            .filter((row) => !where.seq || row.seq > where.seq.gt)
            .sort((a, b) => a.seq - b.seq)
            .slice(0, take),
      ),
    },
    attendanceEvent: {
      findMany: jest.fn(async ({ where }: { where: Where }) =>
        events.filter(
          (event) =>
            event.organizationId === where.organizationId &&
            where.id?.in.includes(event.id),
        ),
      ),
    },
    employee: {
      findMany: jest.fn(async ({ where }: { where: Where }) =>
        (where.id?.in ?? []).map((id) => ({ id, fullName: `Employee ${id}` })),
      ),
    },
    $queryRaw: jest.fn(async (query: { sql: string }) =>
      query.sql.includes('count(*)')
        ? [{ total: unrecorded().length }]
        : unrecorded().slice(0, 50),
    ),
  };
  const prisma = {
    $transaction: (run: (client: typeof db) => unknown) => run(db),
  } as unknown as PrismaService;
  return { db, prisma };
}
