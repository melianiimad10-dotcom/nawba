import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MerkleTree, witnessLeaf } from '@nawba/shared';
import { ledgerEntryHash } from '../ledger/ledger.format';
import { PrismaService } from '../prisma/prisma.service';

const BATCH_SIZE = 5000;
const READ_TIMEOUT_MS = 120_000;
const MAX_ORGANIZATIONS = 50;
/** Lower than any entry number, for a register without entries. */
const BEFORE_FIRST = -(2 ** 31);

type Db = Prisma.TransactionClient;

interface CachedTree {
  tree: MerkleTree;
  /** Entry number of each leaf, in ascending order. */
  seqs: number[];
  /** Fingerprint of the rows behind the leaves. */
  print: string;
}

/** One consistent reading of an organization's register. */
export interface RegisterTree {
  tree: MerkleTree;
  size: number;
  seqs: number[];
  readAt: Date;
}

const nodeSha256 = (data: Uint8Array): Uint8Array =>
  createHash('sha256').update(data).digest();

/**
 * Merkle trees of the attendance registers. Leaves are computed from the
 * content of the rows, never from their stored hash. A tree is reused only
 * while a fingerprint of that content, computed by PostgreSQL at every
 * reading, is unchanged: editing an old row therefore changes the tree.
 */
@Injectable()
export class WitnessTreesService {
  private readonly cache = new Map<string, CachedTree>();
  private readonly running = new Map<string, Promise<RegisterTree>>();
  /** Secret, so that two contents with the same fingerprint cannot be sought. */
  private readonly seed = randomBytes(8).readBigInt64BE();

  constructor(private readonly prisma: PrismaService) {}

  /** Read the register once at a time; simultaneous callers share the answer. */
  read(organizationId: string): Promise<RegisterTree> {
    const current = this.running.get(organizationId);
    if (current) return current;
    const reading = this.load(organizationId).finally(() =>
      this.running.delete(organizationId),
    );
    this.running.set(organizationId, reading);
    return reading;
  }

  private async load(organizationId: string): Promise<RegisterTree> {
    const readAt = new Date();
    const cached = this.cache.get(organizationId);
    // Taken out first: a failure halfway must not leave a partial tree behind.
    this.cache.delete(organizationId);
    const next = await this.prisma.$transaction(
      (db) => this.refresh(db, organizationId, cached),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: READ_TIMEOUT_MS,
      },
    );
    this.remember(organizationId, next);
    const { tree, seqs } = next;
    return { tree, size: tree.size, seqs, readAt };
  }

  private remember(organizationId: string, next: CachedTree): void {
    this.cache.set(organizationId, next);
    const [oldest] = this.cache.keys();
    if (this.cache.size > MAX_ORGANIZATIONS) this.cache.delete(oldest);
  }

  private async refresh(
    db: Db,
    organizationId: string,
    cached: CachedTree | undefined,
  ): Promise<CachedTree> {
    const last = cached?.seqs.at(-1) ?? BEFORE_FIRST;
    const [state] = await db.$queryRaw<
      { known: string; total: string; entries: number }[]
    >(Prisma.sql`
      SELECT coalesce(sum(print) FILTER (WHERE seq <= ${last}), 0)::text AS known,
        coalesce(sum(print), 0)::text AS total,
        count(*)::int AS entries
      FROM (
        SELECT seq, hashtextextended(
          seq::text || prev_hash || payload, ${this.seed}::bigint) AS print
        FROM attendance_ledger WHERE organization_id = ${organizationId}::uuid
      ) AS rows`);
    const reusable = cached && cached.print === state.known;
    const next = reusable
      ? { ...cached, print: state.total }
      : { tree: new MerkleTree(nodeSha256), seqs: [], print: state.total };
    if (next.tree.size !== state.entries) {
      await this.appendRows(db, organizationId, next);
    }
    return next;
  }

  private async appendRows(
    db: Db,
    organizationId: string,
    { tree, seqs }: CachedTree,
  ): Promise<void> {
    let count: number;
    do {
      const rows = await db.attendanceLedger.findMany({
        where: { organizationId, seq: { gt: seqs.at(-1) ?? BEFORE_FIRST } },
        orderBy: { seq: 'asc' },
        take: BATCH_SIZE,
        select: { seq: true, prevHash: true, payload: true },
      });
      for (const { seq, prevHash, payload } of rows) {
        tree.append(witnessLeaf(seq, ledgerEntryHash(prevHash, payload)));
        seqs.push(seq);
      }
      count = rows.length;
    } while (count === BATCH_SIZE);
  }
}
