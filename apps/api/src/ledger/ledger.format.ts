import { createHash } from 'node:crypto';
import type { AttendanceEvent } from '@prisma/client';
import { LEDGER_FORMAT, type LedgerIssue } from '@nawba/shared';

/** Previous hash of the first entry of every chain. */
export const GENESIS_HASH = '0'.repeat(64);

/** Name of each payload line, in the order written by migration 0011. */
export const LEDGER_FIELDS = [
  'format',
  'organizationId',
  'seq',
  'eventId',
  'employeeId',
  'branchId',
  'type',
  'source',
  'occurredAt',
  'createdAt',
  'createdByUserId',
  'deviceId',
  'reason',
] as const;

export type LedgerField = (typeof LEDGER_FIELDS)[number];
export type LedgerPayload = Record<LedgerField, string>;
export type LedgerChanges = LedgerIssue['changes'];

/** The event columns covered by the ledger. */
export type LedgerEvent = Pick<
  AttendanceEvent,
  | 'id'
  | 'organizationId'
  | 'employeeId'
  | 'branchId'
  | 'type'
  | 'source'
  | 'occurredAt'
  | 'createdAt'
  | 'createdByUserId'
  | 'deviceId'
  | 'reason'
>;

/** The stored columns needed to check one entry. */
export interface LedgerRow {
  organizationId: string;
  seq: number;
  eventId: string;
  employeeId: string;
  payload: string;
  prevHash: string;
  hash: string;
}

/** Lowercase hexadecimal SHA-256 of a UTF-8 string, like SQL ledger_digest. */
export function ledgerDigest(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function digestOrDash(value: string | null): string {
  return value === null ? '-' : ledgerDigest(value);
}

/** Rebuild the exact text the SQL trigger writes for an event. */
export function buildLedgerPayload(event: LedgerEvent, seq: number): string {
  return [
    LEDGER_FORMAT,
    event.organizationId,
    String(seq),
    event.id,
    event.employeeId,
    event.branchId,
    event.type,
    event.source,
    event.occurredAt.toISOString(),
    event.createdAt.toISOString(),
    event.createdByUserId ?? '-',
    digestOrDash(event.deviceId),
    digestOrDash(event.reason),
  ].join('\n');
}

/** Hash of an entry: it covers the previous hash and the whole payload. */
export function ledgerEntryHash(prevHash: string, payload: string): string {
  return ledgerDigest(`${prevHash}\n${payload}`);
}

/** Split a payload into named fields, or null when its shape is not ours. */
export function parseLedgerPayload(payload: string): LedgerPayload | null {
  const lines = payload.split('\n');
  if (lines.length !== LEDGER_FIELDS.length || lines[0] !== LEDGER_FORMAT) {
    return null;
  }
  return Object.fromEntries(
    LEDGER_FIELDS.map((field, index) => [field, lines[index]]),
  ) as LedgerPayload;
}

/** List the fields that differ between a recorded payload and another one. */
export function diffLedgerPayloads(
  recorded: string,
  current: string,
): LedgerChanges {
  const before = parseLedgerPayload(recorded);
  const after = parseLedgerPayload(current);
  if (!before || !after) return [];
  return LEDGER_FIELDS.filter((field) => before[field] !== after[field]).map(
    (field) => ({ field, recorded: before[field], current: after[field] }),
  );
}

/**
 * True when the entry is consistent on its own: its hash matches its content
 * and the columns used for lookups repeat what the hashed payload says.
 */
export function isLedgerRowIntact(row: LedgerRow): boolean {
  const payload = parseLedgerPayload(row.payload);
  return (
    payload !== null &&
    row.hash === ledgerEntryHash(row.prevHash, row.payload) &&
    payload.organizationId === row.organizationId &&
    payload.seq === String(row.seq) &&
    payload.eventId === row.eventId &&
    payload.employeeId === row.employeeId
  );
}
