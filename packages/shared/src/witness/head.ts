import { fromBase64, fromHex, textBytes, toHex } from './bytes';
import { verifyEd25519 } from './ed25519';
import { leafHash, verifyConsistency, verifyInclusion } from './merkle';
import { sha256 } from './sha2';

/** Signed text for "this is the whole register now". */
export const TREE_HEAD_FORMAT = 'nawba-tree-head-v1';
/** Signed text for "the first N entries were these"; never the latest state. */
export const TREE_ROOT_FORMAT = 'nawba-tree-root-v1';
const LEAF_FORMAT = 'nawba-witness-leaf-v1';

const MAX_SIZE = 2 ** 31 - 1;
const HASH = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const ISO_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const KEY_LENGTH = 32;
const SIGNATURE_LENGTH = 64;
/** A proof never holds more than two hashes per level. */
const MAX_PROOF = 64;

export type TreeHeadFormat = typeof TREE_HEAD_FORMAT | typeof TREE_ROOT_FORMAT;

/** Signed state of one organization's register. It holds no personal data. */
export interface TreeHead {
  format: TreeHeadFormat;
  organizationId: string;
  /** Number of entries. */
  size: number;
  /** Root of the Merkle tree, hexadecimal. */
  root: string;
  issuedAt: string;
  /** Raw Ed25519 key, base64. */
  publicKey: string;
  signature: string;
}

export interface ConsistencyProof {
  from: number;
  to: number;
  fromRoot: string;
  toRoot: string;
  proof: string[];
}

/** One of the caller's own entries, with its place in the tree. */
export interface InclusionProof {
  seq: number;
  index: number;
  size: number;
  root: string;
  payload: string;
  prevHash: string;
  proof: string[];
}

/** Text covered by a tree head signature: every other field, one per line. */
export function treeHeadMessage(head: Omit<TreeHead, 'signature'>): string {
  return [
    head.format,
    head.organizationId,
    String(head.size),
    head.root,
    head.issuedAt,
    head.publicKey,
  ].join('\n');
}

/** Data of one leaf: the position and the hash of the entry. */
export function witnessLeaf(seq: number, entryHash: string): Uint8Array {
  return textBytes(`${LEAF_FORMAT}\n${seq}\n${entryHash}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const matches = (value: unknown, pattern: RegExp) =>
  typeof value === 'string' && pattern.test(value);

const isSize = (value: unknown) =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) <= MAX_SIZE;

const isBytes = (value: unknown, length: number) =>
  typeof value === 'string' && fromBase64(value, length) !== null;

const isHashList = (value: unknown) =>
  Array.isArray(value) &&
  value.length <= MAX_PROOF &&
  value.every((item) => matches(item, HASH));

/** Strict shape check; no field can then imitate another in the signed text. */
export function isTreeHead(
  value: unknown,
  format: TreeHeadFormat = TREE_HEAD_FORMAT,
): value is TreeHead {
  return (
    isRecord(value) &&
    value.format === format &&
    matches(value.organizationId, UUID) &&
    isSize(value.size) &&
    matches(value.root, HASH) &&
    matches(value.issuedAt, ISO_TIME) &&
    isBytes(value.publicKey, KEY_LENGTH) &&
    isBytes(value.signature, SIGNATURE_LENGTH)
  );
}

/** Shape check of an answer to a consistency request. */
export function isConsistencyProof(value: unknown): value is ConsistencyProof {
  return (
    isRecord(value) &&
    isSize(value.from) &&
    isSize(value.to) &&
    matches(value.fromRoot, HASH) &&
    matches(value.toRoot, HASH) &&
    isHashList(value.proof)
  );
}

/** Shape check of an answer to an inclusion request. */
export function isInclusionProof(value: unknown): value is InclusionProof {
  return (
    isRecord(value) &&
    isSize(value.seq) &&
    isSize(value.index) &&
    isSize(value.size) &&
    matches(value.root, HASH) &&
    typeof value.payload === 'string' &&
    matches(value.prevHash, HASH) &&
    isHashList(value.proof)
  );
}

/** Check a head with a key the caller already trusts. */
export function verifyTreeHead(head: TreeHead, trustedKey: string): boolean {
  const key = fromBase64(trustedKey, KEY_LENGTH);
  const signature = fromBase64(head.signature, SIGNATURE_LENGTH);
  return (
    key !== null &&
    signature !== null &&
    head.publicKey === trustedKey &&
    verifyEd25519(textBytes(treeHeadMessage(head)), signature, key)
  );
}

type HexRoot = Pick<TreeHead, 'size' | 'root'>;
const decoded = ({ size, root }: HexRoot) => ({ size, root: fromHex(root) });

/** Check that the larger state only adds entries to the smaller one. */
export function extendsRegister(
  small: HexRoot,
  large: HexRoot,
  proof: string[],
): boolean {
  return verifyConsistency(decoded(small), decoded(large), proof.map(fromHex));
}

/**
 * Check that an own entry is, unchanged, in the state kept by the phone. The
 * entry's hash is computed here from its content.
 */
export function holdsEntry(kept: HexRoot, entry: InclusionProof): boolean {
  if (entry.payload.split('\n')[2] !== String(entry.seq)) return false;
  const hash = toHex(sha256(textBytes(`${entry.prevHash}\n${entry.payload}`)));
  return (
    entry.size === kept.size &&
    verifyInclusion(
      leafHash(witnessLeaf(entry.seq, hash)),
      entry.index,
      decoded(kept),
      entry.proof.map(fromHex),
    )
  );
}
