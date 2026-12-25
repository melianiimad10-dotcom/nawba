import {
  isConsistencyProof,
  isInclusionProof,
  isTreeHead,
  TREE_ROOT_FORMAT,
  type InclusionProof,
  type TreeHead,
  type WitnessServer,
} from '@nawba/shared/dist/witness';

/** Status of "the register has no such size". */
const CONFLICT = 409;
const NOT_FOUND = 404;

/** Fetch and check the shape; anything unexpected is a failure, not a proof. */
async function ask<T>(
  path: string,
  isExpected: (value: unknown) => value is T,
  absent?: number,
): Promise<T | null> {
  const response = await fetch(`/api/witness/${path}`, { cache: 'no-store' });
  if (absent && response.status === absent) return null;
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const value: unknown = await response.json();
  if (!isExpected(value)) throw new Error('Unexpected answer.');
  return value;
}

/** The register's server, as the shared checking code expects it. */
export const witnessServer: WitnessServer = {
  async head() {
    const head = await ask('head', (value): value is TreeHead => isTreeHead(value));
    if (!head) throw new Error('Unexpected answer.');
    return head;
  },
  root: (size) =>
    ask(
      `root?size=${size}`,
      (value): value is TreeHead => isTreeHead(value, TREE_ROOT_FORMAT),
      CONFLICT,
    ),
  consistency: (from, to) =>
    ask(`consistency?from=${from}&to=${to}`, isConsistencyProof, CONFLICT),
};

/** Latest own entry in a register of this size; null when there is none. */
export function fetchOwnEntry(size: number): Promise<InclusionProof | null> {
  return ask(`inclusion?size=${size}`, isInclusionProof, NOT_FOUND);
}
