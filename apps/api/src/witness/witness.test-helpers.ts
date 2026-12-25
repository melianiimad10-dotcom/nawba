import {
  MerkleTree,
  toHex,
  TREE_HEAD_FORMAT,
  TREE_ROOT_FORMAT,
  treeHeadMessage,
  witnessLeaf,
  type TreeHead,
  type TreeHeadFormat,
  type WitnessServer,
} from '@nawba/shared';
import { ledgerDigest } from '../ledger/ledger.format';
import { testSigner } from '../ledger/ledger.test-helpers';

export const ORGANIZATION = '6f1d1c1e-8f0a-4c55-9d43-0c9f6f0f2a11';
let clock = Date.parse('2026-12-24T08:00:00.000Z');

/** A server in memory whose register can be rewritten at will. */
export class FakeRegister implements WitnessServer {
  signer = testSigner();
  tree = new MerkleTree();

  constructor(entries: string[]) {
    this.rewrite(entries);
  }

  rewrite(entries: string[]): void {
    this.tree = new MerkleTree();
    entries.forEach((entry) => this.add(entry));
  }

  add(entry: string): void {
    this.tree.append(witnessLeaf(this.tree.size + 1, ledgerDigest(entry)));
  }

  sign(size: number, format: TreeHeadFormat): TreeHead {
    clock += 1000;
    const unsigned = {
      format,
      organizationId: ORGANIZATION,
      size,
      root: toHex(this.tree.root(size)),
      issuedAt: new Date(clock).toISOString(),
      publicKey: this.signer.publicKey,
    };
    return {
      ...unsigned,
      signature: this.signer.sign(treeHeadMessage(unsigned)),
    };
  }

  async head() {
    return this.sign(this.tree.size, TREE_HEAD_FORMAT);
  }

  async root(size: number) {
    return size > this.tree.size ? null : this.sign(size, TREE_ROOT_FORMAT);
  }

  async consistency(from: number, to: number) {
    if (to > this.tree.size) return null;
    return {
      from,
      to,
      fromRoot: toHex(this.tree.root(from)),
      toRoot: toHex(this.tree.root(to)),
      proof: this.tree.consistency(from, to).map(toHex),
    };
  }
}
