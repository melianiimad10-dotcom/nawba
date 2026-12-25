import {
  checkRegister,
  compareWithColleague,
  startAgain,
  type CheckResult,
  type CompareResult,
  type WitnessRecord,
} from '@nawba/shared/dist/witness';
import { witnessServer } from './server';
import {
  markReported,
  readRecord,
  saveRecord,
  takeTurn,
  type WitnessOwner,
} from './store';

const WAIT_MS = 5 * 60_000;

/** offline: no conclusion. storage: this browser keeps nothing. */
export type WatchResult = CheckResult | 'recent' | 'offline' | 'storage';

/** Tell the company which state this phone holds; a failure is retried later. */
async function report(owner: WitnessOwner, record: WitnessRecord) {
  const { kept, conflict, reported } = record;
  if (!kept || (conflict && reported)) return;
  const { size, root } = kept.head;
  const response = await fetch('/api/witness/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ size, root, conflict: conflict !== null }),
  }).catch(() => null);
  if (response?.ok && conflict) markReported(owner, conflict.detectedAt);
}

/** Check the register once, unless this was done a few minutes ago. */
export async function watchRegister(
  owner: WitnessOwner,
  force = false,
): Promise<WatchResult> {
  let started;
  try {
    started = readRecord(owner);
    if (!takeTurn(owner, Date.now(), force ? 0 : WAIT_MS)) return 'recent';
  } catch {
    return 'storage';
  }
  let outcome;
  try {
    const now = new Date().toISOString();
    const { organizationId } = owner;
    outcome = await checkRegister(
      started.record,
      organizationId,
      witnessServer,
      now,
    );
  } catch {
    return 'offline';
  }
  if (outcome.result === 'account_changed') return 'account_changed';
  try {
    const changed = outcome.record !== started.record;
    const record = changed
      ? saveRecord(owner, started.raw, outcome.record)
      : started.record;
    await report(owner, record);
    return record.conflict ? 'conflict' : outcome.result;
  } catch {
    return 'storage';
  }
}

/** Compare with the code of a colleague; keep the evidence of a mismatch. */
export async function compareCodes(
  owner: WitnessOwner,
  text: string,
): Promise<CompareResult | 'offline'> {
  try {
    const { raw, record } = readRecord(owner);
    const now = new Date().toISOString();
    const outcome = await compareWithColleague(record, text, witnessServer, now);
    if (outcome.result === 'conflict') {
      await report(owner, saveRecord(owner, raw, outcome.record));
    }
    return outcome.result;
  } catch {
    return 'offline';
  }
}

/** Trust today's register from now on; the evidence stays in the archive. */
export function trustAgain(owner: WitnessOwner): Promise<WatchResult> {
  const { raw, record } = readRecord(owner);
  saveRecord(owner, raw, startAgain(record));
  return watchRegister(owner, true);
}
