import { comparisonCode, parseComparison } from './code';
import {
  extendsRegister,
  verifyTreeHead,
  type ConsistencyProof,
  type TreeHead,
} from './head';

export const EVIDENCE_FORMAT = 'nawba-witness-evidence-v1';

/**
 * rewritten: the kept state is not the start of the new one.
 * shrunk: the register has fewer entries than before.
 * key_changed: another key signs now.
 * bad_signature: our key is named, but the signature is wrong.
 * split_view: a colleague holds a signed state that ours does not agree with.
 */
export type WitnessConflict =
  | 'rewritten'
  | 'shrunk'
  | 'key_changed'
  | 'bad_signature'
  | 'split_view';

/** Self-contained file: scripts/verify-witness.mjs checks it alone. */
export interface WitnessEvidence {
  format: typeof EVIDENCE_FORMAT;
  kind: WitnessConflict;
  detectedAt: string;
  /** Key this phone trusted since its first visit. */
  publicKey: string;
  kept: TreeHead;
  received: TreeHead;
  /** Proof the server gave between both states, when it gave one. */
  proof: string[] | null;
  /** Another state signed by the server that contradicts one of the two. */
  counter: TreeHead | null;
}

export interface KeptState {
  publicKey: string;
  head: TreeHead;
  /** First visit; every state since then extends the one seen that day. */
  since: string;
  checkedAt: string;
}

/** Everything a phone keeps for one account in one organization. */
export interface WitnessRecord {
  version: 1;
  kept: KeptState | null;
  conflict: WitnessEvidence | null;
  /** The company was told about the conflict. */
  reported: boolean;
  /** Older evidence; starting again never deletes it. */
  past: WitnessEvidence[];
}

/**
 * Questions put to the server. Null means it answered that it has no such
 * size; every other failure is thrown, and is never read as a contradiction.
 */
export interface WitnessServer {
  head(): Promise<TreeHead>;
  root(size: number): Promise<TreeHead | null>;
  consistency(from: number, to: number): Promise<ConsistencyProof | null>;
}

export type CheckResult =
  | 'first'
  | 'unchanged'
  | 'grown'
  | 'account_changed'
  | 'conflict';

export interface CheckOutcome {
  result: CheckResult;
  record: WitnessRecord;
}

export const EMPTY_RECORD: WitnessRecord = {
  version: 1,
  kept: null,
  conflict: null,
  reported: false,
  past: [],
};

type Relation =
  | { status: 'same' | 'missing' }
  | { status: 'different'; proof: string[] | null };

/** Compare two signed states through a proof this phone checks itself. */
async function relate(
  one: TreeHead,
  two: TreeHead,
  server: WitnessServer,
): Promise<Relation> {
  if (one.size === two.size) {
    return one.root === two.root
      ? { status: 'same' }
      : { status: 'different', proof: null };
  }
  const [small, large] = one.size < two.size ? [one, two] : [two, one];
  const answer = await server.consistency(small.size, large.size);
  if (!answer) return { status: 'missing' };
  return extendsRegister(small, large, answer.proof)
    ? { status: 'same' }
    : { status: 'different', proof: answer.proof };
}

/** Get the server to sign a statement that contradicts one of the states. */
async function findCounter(
  heads: TreeHead[],
  publicKey: string,
  server: WitnessServer,
): Promise<TreeHead | null> {
  for (const head of heads) {
    // Extra evidence only: losing the connection here changes no conclusion.
    const other = await server.root(head.size).catch(() => null);
    if (
      other &&
      other.size === head.size &&
      other.root !== head.root &&
      other.organizationId === head.organizationId &&
      verifyTreeHead(other, publicKey)
    ) {
      return other;
    }
  }
  return null;
}

function withConflict(
  record: WitnessRecord,
  kept: KeptState,
  details: Pick<WitnessEvidence, 'kind' | 'received' | 'detectedAt'> &
    Partial<Pick<WitnessEvidence, 'proof' | 'counter'>>,
): CheckOutcome {
  const conflict: WitnessEvidence = {
    format: EVIDENCE_FORMAT,
    publicKey: kept.publicKey,
    kept: kept.head,
    proof: null,
    counter: null,
    ...details,
  };
  return { result: 'conflict', record: { ...record, conflict, reported: false } };
}

/** First visit: nothing to compare yet, so the key is trusted from here on. */
function firstVisit(
  record: WitnessRecord,
  received: TreeHead,
  now: string,
): CheckOutcome {
  if (!verifyTreeHead(received, received.publicKey)) {
    throw new Error('The first state received is not signed.');
  }
  const kept = {
    publicKey: received.publicKey,
    head: received,
    since: now,
    checkedAt: now,
  };
  return { result: 'first', record: { ...record, kept } };
}

/**
 * Fetch the current state and replace the kept one only when it extends it.
 * A contradiction freezes the record until the person decides otherwise.
 */
export async function checkRegister(
  record: WitnessRecord,
  organizationId: string,
  server: WitnessServer,
  now: string,
): Promise<CheckOutcome> {
  if (record.conflict) return { result: 'conflict', record };
  const received = await server.head();
  if (received.organizationId !== organizationId) {
    return { result: 'account_changed', record };
  }
  const { kept } = record;
  if (!kept) return firstVisit(record, received, now);
  const found = { received, detectedAt: now };
  if (received.publicKey !== kept.publicKey) {
    return withConflict(record, kept, { ...found, kind: 'key_changed' });
  }
  if (!verifyTreeHead(received, kept.publicKey)) {
    return withConflict(record, kept, { ...found, kind: 'bad_signature' });
  }
  const relation = await relate(kept.head, received, server);
  if (relation.status === 'different') {
    const heads = [kept.head, received];
    const counter = await findCounter(heads, kept.publicKey, server);
    const { proof } = relation;
    return withConflict(record, kept, {
      ...found,
      kind: 'rewritten',
      proof,
      counter,
    });
  }
  const grown = received.size > kept.head.size;
  if (relation.status === 'missing') {
    if (grown) throw new Error('The server lost a state it just signed.');
    return withConflict(record, kept, { ...found, kind: 'shrunk' });
  }
  // A smaller state that ours extends is only a late answer: ours stays.
  const head = grown ? received : kept.head;
  return {
    result: grown ? 'grown' : 'unchanged',
    record: { ...record, kept: { ...kept, head, checkedAt: now } },
  };
}

export type CompareResult =
  | 'same'
  | 'different'
  | 'mistyped'
  | 'other_company'
  | 'other_key'
  | 'not_authentic'
  | 'conflict';

export interface CompareOutcome {
  result: CompareResult;
  record: WitnessRecord;
}

async function compareCode(
  kept: TreeHead,
  typed: { size: number; code: string },
  server: WitnessServer,
): Promise<CompareResult> {
  if (typed.size === kept.size) {
    return comparisonCode(kept) === typed.code ? 'same' : 'different';
  }
  const mineIsSmall = kept.size < typed.size;
  const [from, to] = mineIsSmall
    ? [kept.size, typed.size]
    : [typed.size, kept.size];
  const answer = await server.consistency(from, to);
  if (!answer) return 'different';
  const theirs = {
    size: typed.size,
    root: mineIsSmall ? answer.toRoot : answer.fromRoot,
  };
  const [small, large] = mineIsSmall ? [kept, theirs] : [theirs, kept];
  return comparisonCode(theirs) === typed.code &&
    extendsRegister(small, large, answer.proof)
    ? 'same'
    : 'different';
}

/**
 * Compare with a colleague's phone. A scanned code is signed, so a mismatch
 * is evidence and is kept; a typed one is not, so it only gives an answer.
 */
export async function compareWithColleague(
  record: WitnessRecord,
  text: string,
  server: WitnessServer,
  now: string,
): Promise<CompareOutcome> {
  const { kept } = record;
  const other = parseComparison(text);
  if (!kept || !other) return { result: 'mistyped', record };
  if (other.kind === 'code') {
    return { result: await compareCode(kept.head, other, server), record };
  }
  const { head } = other;
  if (head.organizationId !== kept.head.organizationId) {
    return { result: 'other_company', record };
  }
  if (!verifyTreeHead(head, head.publicKey)) {
    return { result: 'not_authentic', record };
  }
  if (head.publicKey !== kept.publicKey) return { result: 'other_key', record };
  const relation = await relate(kept.head, head, server);
  if (relation.status === 'same') return { result: 'same', record };
  if (record.conflict) return { result: 'different', record };
  const heads = [kept.head, head];
  return withConflict(record, kept, {
    kind: 'split_view',
    received: head,
    detectedAt: now,
    proof: relation.status === 'different' ? relation.proof : null,
    counter: await findCounter(heads, kept.publicKey, server),
  }) as CompareOutcome;
}

/** Start from today's state after an explanation; the evidence is archived. */
export function startAgain(record: WitnessRecord): WitnessRecord {
  const past = record.conflict ? [...record.past, record.conflict] : record.past;
  return { ...EMPTY_RECORD, past };
}
