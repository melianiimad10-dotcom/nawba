import type { WitnessRecord } from '@nawba/shared';

/** One record per account and organization, even on a shared phone. */
export interface WitnessOwner {
  userId: string;
  organizationId: string;
}

export interface StoredRecord {
  /** Exact stored text, to notice that another tab wrote meanwhile. */
  raw: string | null;
  record: WitnessRecord;
}

/** Sent to this window after every write; other windows get `storage`. */
export const WITNESS_EVENT = 'nawba-witness';

const PREFIX = 'nawba.witness.v1';
const NEW_RECORD: WitnessRecord = {
  version: 1,
  kept: null,
  conflict: null,
  reported: false,
  past: [],
};

const recordKey = ({ organizationId, userId }: WitnessOwner) =>
  `${PREFIX}.${organizationId}.${userId}`;
const attemptKey = (owner: WitnessOwner) => `${recordKey(owner)}.attempt`;

/**
 * Read what this phone keeps. Unreadable content is an error, not an empty
 * record: starting afresh in silence would lose the witness.
 */
export function readRecord(owner: WitnessOwner): StoredRecord {
  const raw = localStorage.getItem(recordKey(owner));
  if (raw === null) return { raw, record: NEW_RECORD };
  const record = JSON.parse(raw) as WitnessRecord;
  if (record?.version !== 1 || !Array.isArray(record.past)) {
    throw new Error('Unknown witness record.');
  }
  return { raw, record };
}

function write(owner: WitnessOwner, record: WitnessRecord): WitnessRecord {
  localStorage.setItem(recordKey(owner), JSON.stringify(record));
  window.dispatchEvent(new Event(WITNESS_EVENT));
  return record;
}

/**
 * Save the result of a check that started from `before`. When another tab
 * wrote meanwhile its record stays, except that a contradiction is always
 * added to it. Returns what is stored in the end.
 */
export function saveRecord(
  owner: WitnessOwner,
  before: string | null,
  next: WitnessRecord,
): WitnessRecord {
  const current = readRecord(owner);
  if (current.raw === before) return write(owner, next);
  if (!next.conflict || current.record.conflict) return current.record;
  return write(owner, {
    ...current.record,
    kept: next.kept,
    conflict: next.conflict,
    reported: false,
  });
}

/** Remember that the company received the report of this contradiction. */
export function markReported(owner: WitnessOwner, detectedAt: string): void {
  const { record } = readRecord(owner);
  if (record.conflict?.detectedAt === detectedAt) {
    write(owner, { ...record, reported: true });
  }
}

/** True when a check may start now; notes the attempt. */
export function takeTurn(owner: WitnessOwner, now: number, wait: number) {
  const last = Number(localStorage.getItem(attemptKey(owner)));
  // A clock set back must not block the checks.
  if (last <= now && now - last < wait) return false;
  localStorage.setItem(attemptKey(owner), String(now));
  return true;
}
