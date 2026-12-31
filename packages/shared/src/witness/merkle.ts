import { joinBytes, sameBytes } from './bytes';
import { sha256 } from './sha2';

/* Merkle tree of RFC 6962 section 2.1, checked as in RFC 9162 section 2.1. */

export type Hasher = (data: Uint8Array) => Uint8Array;

const HASH_LENGTH = 32;
const LEAF_PREFIX = Uint8Array.of(0);
const NODE_PREFIX = Uint8Array.of(1);

/** Hash of a leaf; the prefix keeps it apart from an inner node. */
export function leafHash(data: Uint8Array, hash: Hasher = sha256): Uint8Array {
  return hash(joinBytes(LEAF_PREFIX, data));
}

/** Hash of an inner node. */
export function nodeHash(
  left: Uint8Array,
  right: Uint8Array,
  hash: Hasher = sha256,
): Uint8Array {
  return hash(joinBytes(NODE_PREFIX, left, right));
}

/** Largest power of two strictly below a size of at least 2. */
function splitPoint(size: number): number {
  return 2 ** (31 - Math.clz32(size - 1));
}

const isPowerOfTwo = (size: number) => (size & (size - 1)) === 0;

/** Growing list of hashes in one block of memory. */
class HashList {
  private bytes = new Uint8Array(HASH_LENGTH * 16);
  length = 0;

  push(hash: Uint8Array): void {
    const offset = this.length * HASH_LENGTH;
    if (offset === this.bytes.length) {
      const larger = new Uint8Array(this.bytes.length * 2);
      larger.set(this.bytes);
      this.bytes = larger;
    }
    this.bytes.set(hash, offset);
    this.length += 1;
  }

  at(index: number): Uint8Array {
    const offset = index * HASH_LENGTH;
    return this.bytes.slice(offset, offset + HASH_LENGTH);
  }
}

/**
 * Append-only tree that remembers every complete subtree, so that any past
 * root or proof costs a few hashes. Older sizes stay valid after an append.
 */
export class MerkleTree {
  private readonly levels: HashList[] = [new HashList()];

  constructor(private readonly hash: Hasher = sha256) {}

  get size(): number {
    return this.levels[0].length;
  }

  /** Add one leaf, given as data. */
  append(data: Uint8Array): void {
    let current = leafHash(data, this.hash);
    let index = this.size;
    this.levels[0].push(current);
    for (let level = 0; index % 2 === 1; level += 1) {
      current = nodeHash(this.levels[level].at(index - 1), current, this.hash);
      index = (index - 1) / 2;
      this.levels[level + 1] ??= new HashList();
      this.levels[level + 1].push(current);
    }
  }

  /** Root of the first `size` leaves. */
  root(size = this.size): Uint8Array {
    this.requireSize(size);
    return size === 0 ? this.hash(new Uint8Array()) : this.range(0, size);
  }

  /** Proof that the tree of size `to` extends the tree of size `from`. */
  consistency(from: number, to: number): Uint8Array[] {
    this.requireSize(to);
    if (from < 0 || from > to) throw new RangeError('Invalid tree size.');
    return from === 0 ? [] : this.subproof(from, 0, to, true);
  }

  /** Proof that the leaf at `index` belongs to the tree of this size. */
  inclusion(index: number, size: number): Uint8Array[] {
    this.requireSize(size);
    if (index < 0 || index >= size) throw new RangeError('Invalid leaf.');
    return this.path(index, 0, size);
  }

  private requireSize(size: number): void {
    if (!Number.isInteger(size) || size < 0 || size > this.size) {
      throw new RangeError('Invalid tree size.');
    }
  }

  private range(start: number, size: number): Uint8Array {
    if (isPowerOfTwo(size)) {
      return this.levels[Math.log2(size)].at(start / size);
    }
    const split = splitPoint(size);
    return nodeHash(
      this.range(start, split),
      this.range(start + split, size - split),
      this.hash,
    );
  }

  private subproof(
    from: number,
    start: number,
    size: number,
    complete: boolean,
  ): Uint8Array[] {
    if (from === size) return complete ? [] : [this.range(start, size)];
    const split = splitPoint(size);
    const rest = size - split;
    return from <= split
      ? [
          ...this.subproof(from, start, split, complete),
          this.range(start + split, rest),
        ]
      : [
          ...this.subproof(from - split, start + split, rest, false),
          this.range(start, split),
        ];
  }

  private path(index: number, start: number, size: number): Uint8Array[] {
    if (size === 1) return [];
    const split = splitPoint(size);
    const rest = size - split;
    return index < split
      ? [...this.path(index, start, split), this.range(start + split, rest)]
      : [
          ...this.path(index - split, start + split, rest),
          this.range(start, split),
        ];
  }
}

export interface SizedRoot {
  size: number;
  root: Uint8Array;
}

/** Check that `to` only adds leaves after those of `from` (RFC 9162, 2.1.4.2). */
export function verifyConsistency(
  from: SizedRoot,
  to: SizedRoot,
  proof: Uint8Array[],
): boolean {
  if (from.size > to.size) return false;
  if (from.size === 0) {
    return proof.length === 0 && sameBytes(from.root, sha256(new Uint8Array()));
  }
  if (from.size === to.size) {
    return proof.length === 0 && sameBytes(from.root, to.root);
  }
  const path = isPowerOfTwo(from.size) ? [from.root, ...proof] : proof;
  if (proof.length === 0) return false;
  let first = from.size - 1;
  let second = to.size - 1;
  while (first & 1) {
    first >>>= 1;
    second >>>= 1;
  }
  let oldRoot = path[0];
  let newRoot = path[0];
  for (const item of path.slice(1)) {
    if (second === 0) return false;
    if (first & 1 || first === second) {
      oldRoot = nodeHash(item, oldRoot);
      newRoot = nodeHash(item, newRoot);
      while (!(first & 1) && first !== 0) {
        first >>>= 1;
        second >>>= 1;
      }
    } else {
      newRoot = nodeHash(newRoot, item);
    }
    first >>>= 1;
    second >>>= 1;
  }
  return (
    second === 0 && sameBytes(oldRoot, from.root) && sameBytes(newRoot, to.root)
  );
}

/** Check that a leaf hash sits at `index` in a tree (RFC 9162, 2.1.3.2). */
export function verifyInclusion(
  leaf: Uint8Array,
  index: number,
  tree: SizedRoot,
  proof: Uint8Array[],
): boolean {
  if (index < 0 || index >= tree.size) return false;
  let position = index;
  let last = tree.size - 1;
  let result = leaf;
  for (const item of proof) {
    if (last === 0) return false;
    if (position & 1 || position === last) {
      result = nodeHash(item, result);
      while (!(position & 1) && position !== 0) {
        position >>>= 1;
        last >>>= 1;
      }
    } else {
      result = nodeHash(result, item);
    }
    position >>>= 1;
    last >>>= 1;
  }
  return last === 0 && sameBytes(result, tree.root);
}
