import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import {
  fromHex,
  leafHash,
  MerkleTree,
  nodeHash,
  sha256,
  sha512,
  toHex,
  verifyConsistency,
  verifyEd25519,
  verifyInclusion,
} from '@nawba/shared';

/** Inputs and roots published with the Certificate Transparency reference code. */
const LEAVES = [
  '',
  '00',
  '10',
  '2021',
  '3031',
  '40414243',
  '5051525354555657',
  '606162636465666768696a6b6c6d6e6f',
];
const ROOTS = [
  '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d',
  'fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125',
  'aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77',
  'd37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7',
  '4e3bbb1f7b478dcfe71fb631631519a3bca12c9aefca1612bfce4c13a86264d4',
  '76e67dadbcdf1e10e1b74ddc608abd2f98dfb16fbce75277b5232a127f2087ef',
  'ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c',
  '5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328',
];
const FIRST_LEAF_PROOF = [
  '96a296d224f285c67bee93c30f8a309157f0daa35dc5b87e410b78630a09cfc7',
  '5f083f0a1a33ca076a95279832580db3e0ef4584bdff1f54c8a360f50de3031e',
  '6b47aaf29ee3c2af9af889bc1fb9254dabd31177f16232dd6aab035ca39bf6e4',
];

const MAX = 70;
const data = Array.from({ length: MAX }, (_, i) => Buffer.from(`entry ${i}`));
const tree = new MerkleTree();
data.forEach((item) => tree.append(item));

/** The definition of RFC 6962, written as slowly and plainly as possible. */
function naiveRoot(items: Uint8Array[]): Uint8Array {
  if (items.length === 0) return sha256(new Uint8Array());
  if (items.length === 1) return leafHash(items[0]);
  let split = 1;
  while (split * 2 < items.length) split *= 2;
  return nodeHash(naiveRoot(items.slice(0, split)), naiveRoot(items.slice(split)));
}

function naiveSubproof(from: number, items: Uint8Array[], complete: boolean): Uint8Array[] {
  if (from === items.length) return complete ? [] : [naiveRoot(items)];
  let split = 1;
  while (split * 2 < items.length) split *= 2;
  const [left, right] = [items.slice(0, split), items.slice(split)];
  return from <= split
    ? [...naiveSubproof(from, left, complete), naiveRoot(right)]
    : [...naiveSubproof(from - split, right, false), naiveRoot(left)];
}

const roots = Array.from({ length: MAX + 1 }, (_, size) => naiveRoot(data.slice(0, size)));

describe('hashes and signatures without node:crypto', () => {
  it('matches node:crypto around block limits', () => {
    for (const length of [0, 1, 55, 56, 63, 64, 111, 112, 127, 128, 500]) {
      const bytes = randomBytes(length);
      const digest = (name: string) => createHash(name).update(bytes).digest('hex');
      expect(toHex(sha256(bytes))).toBe(digest('sha256'));
      expect(toHex(sha512(bytes))).toBe(digest('sha512'));
    }
  });

  it('accepts real Ed25519 signatures and refuses altered ones', () => {
    for (let round = 0; round < 5; round += 1) {
      const { privateKey, publicKey } = generateKeyPairSync('ed25519');
      const key = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
      const message = randomBytes(40 * round);
      const signature = sign(null, message, privateKey);
      expect(verifyEd25519(message, signature, key)).toBe(true);
      const altered = Buffer.from(signature);
      altered[round] ^= 1;
      expect(verifyEd25519(message, altered, key)).toBe(false);
      expect(verifyEd25519(randomBytes(9), signature, key)).toBe(false);
      expect(verifyEd25519(message, signature, randomBytes(32))).toBe(false);
    }
  });
});

describe('Merkle tree', () => {
  it('gives the published roots and proof', () => {
    const published = new MerkleTree();
    expect(toHex(published.root())).toBe(createHash('sha256').digest('hex'));
    LEAVES.forEach((leaf, index) => {
      published.append(fromHex(leaf));
      expect(toHex(published.root())).toBe(ROOTS[index]);
    });
    expect(published.inclusion(0, 8).map(toHex)).toEqual(FIRST_LEAF_PROOF);
  });

  it('matches the naive roots and proofs for every pair of sizes', () => {
    for (let to = 0; to <= MAX; to += 1) {
      expect(tree.root(to)).toEqual(roots[to]);
      for (let from = 0; from <= to; from += 1) {
        const proof = tree.consistency(from, to);
        const expected = from ? naiveSubproof(from, data.slice(0, to), true) : [];
        expect(proof).toEqual(expected);
        const old = { size: from, root: roots[from] };
        const next = { size: to, root: roots[to] };
        expect(verifyConsistency(old, next, proof)).toBe(true);
      }
    }
  });

  it('refuses a wrong root, a cut proof, and an altered proof', () => {
    const wrong = sha256(Buffer.from('other'));
    function checkInvalidProofs(from: number, to: number) {
      const old = { size: from, root: roots[from] };
      const next = { size: to, root: roots[to] };
      const proof = tree.consistency(from, to);
      const refused = [
        verifyConsistency({ ...old, root: wrong }, next, proof),
        verifyConsistency(old, { ...next, root: wrong }, proof),
        verifyConsistency(old, next, [...proof, wrong]),
        ...proof.map((_, changed) =>
          verifyConsistency(
            old,
            next,
            proof.map((item, i) => (i === changed ? wrong : item)),
          ),
        ),
        proof.length > 0 && verifyConsistency(old, next, proof.slice(1)),
      ];
      expect(refused).not.toContain(true);
    }
    for (let to = 1; to <= MAX; to += 1) {
      for (let from = 1; from <= to; from += 1) {
        checkInvalidProofs(from, to);
      }
    }
  });

  it('proves every leaf of every size, at its own place only', () => {
    for (let size = 1; size <= MAX; size += 1) {
      const whole = { size, root: roots[size] };
      for (let index = 0; index < size; index += 1) {
        const proof = tree.inclusion(index, size);
        const leaf = leafHash(data[index]);
        expect(verifyInclusion(leaf, index, whole, proof)).toBe(true);
        expect(verifyInclusion(leaf, index + 1, whole, proof)).toBe(false);
        expect(verifyInclusion(leafHash(Buffer.from('x')), index, whole, proof)).toBe(false);
      }
    }
  });
});
