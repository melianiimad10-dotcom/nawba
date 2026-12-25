import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  toHex,
  TREE_HEAD_FORMAT,
  TREE_ROOT_FORMAT,
  treeHeadMessage,
  type ConsistencyProof,
  type InclusionProof,
  type TreeHead,
  type TreeHeadFormat,
  type WitnessConsistencyQuery,
  type WitnessInclusionQuery,
  type WitnessReport,
  type WitnessStatus,
} from '@nawba/shared';
import { ADMIN_ROLES, type AuthUser } from '../common/auth';
import { LedgerSigner } from '../ledger/ledger.signer';
import { PrismaService } from '../prisma/prisma.service';
import { WitnessTreesService, type RegisterTree } from './witness-trees.service';

const RECENT_DAYS = 7;
const DAY_MS = 86_400_000;
/** One account cannot fill the table with invented conflicts. */
const MAX_CONFLICTS_PER_USER = 20;

function startOfDay(time: number): Date {
  return new Date(Math.floor(time / DAY_MS) * DAY_MS);
}

@Injectable()
export class WitnessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trees: WitnessTreesService,
    private readonly signer: LedgerSigner,
  ) {}

  /** Sign the current state of the caller's register. */
  async head(user: AuthUser): Promise<TreeHead> {
    const register = await this.trees.read(user.organizationId);
    return this.sign(user, register, register.size, TREE_HEAD_FORMAT);
  }

  /** Sign what the first `size` entries are now. */
  async root(user: AuthUser, size: number): Promise<TreeHead> {
    const register = await this.readUpTo(user, size);
    return this.sign(user, register, size, TREE_ROOT_FORMAT);
  }

  /** Prove that the register at size `to` extends the one at size `from`. */
  async consistency(
    user: AuthUser,
    { from, to }: WitnessConsistencyQuery,
  ): Promise<ConsistencyProof> {
    const { tree } = await this.readUpTo(user, to);
    return {
      from,
      to,
      fromRoot: toHex(tree.root(from)),
      toRoot: toHex(tree.root(to)),
      proof: tree.consistency(from, to).map(toHex),
    };
  }

  /** Prove that one of the caller's own entries is in the register. */
  async inclusion(
    user: AuthUser,
    query: WitnessInclusionQuery,
  ): Promise<InclusionProof> {
    const { organizationId, employeeId } = user;
    if (!employeeId) throw new NotFoundException();
    const register = await this.readUpTo(user, query.size ?? 0);
    const { tree, seqs } = register;
    const size = query.size ?? register.size;
    const last = seqs[size - 1];
    if (last === undefined) throw new NotFoundException();
    const row = await this.prisma.attendanceLedger.findFirst({
      where: {
        organizationId,
        employeeId,
        AND: [{ seq: { lte: last } }, { seq: query.seq }],
      },
      orderBy: { seq: 'desc' },
      select: { seq: true, payload: true, prevHash: true },
    });
    const index = row ? seqs.indexOf(row.seq) : -1;
    if (!row || index < 0) throw new NotFoundException();
    return {
      ...row,
      index,
      size,
      root: toHex(tree.root(size)),
      proof: tree.inclusion(index, size).map(toHex),
    };
  }

  /**
   * Count a phone. Ordinary visits keep one row per account with the day
   * only, so this table does not record when people open the application.
   */
  async report(user: AuthUser, report: WitnessReport): Promise<void> {
    const { size: treeSize, root: rootHash, conflict } = report;
    const { userId, organizationId } = user;
    if (conflict) {
      const known = await this.prisma.ledgerWitness.count({
        where: { userId, conflict: true },
      });
      if (known >= MAX_CONFLICTS_PER_USER) return;
    }
    const seenAt = conflict ? new Date() : startOfDay(Date.now());
    await this.prisma.$transaction([
      this.prisma.ledgerWitness.deleteMany({
        where: { userId, conflict: false, rootHash: { not: rootHash } },
      }),
      this.prisma.ledgerWitness.createMany({
        data: { userId, organizationId, treeSize, rootHash, conflict, seenAt },
        skipDuplicates: true,
      }),
      // A reported conflict keeps its flag and its first date.
      this.prisma.ledgerWitness.updateMany({
        where: { userId, rootHash, conflict: false },
        data: { conflict, seenAt },
      }),
    ]);
  }

  /** How many colleagues checked lately; never who. */
  async status(user: AuthUser): Promise<WitnessStatus> {
    const { organizationId } = user;
    const since = startOfDay(Date.now() - RECENT_DAYS * DAY_MS);
    const colleagues = await this.prisma.ledgerWitness.groupBy({
      by: ['userId'],
      where: { organizationId, userId: { not: user.userId }, seenAt: { gte: since } },
    });
    const isAdmin = ADMIN_ROLES.some((role) => user.roles.includes(role));
    return {
      colleagues: colleagues.length,
      days: RECENT_DAYS,
      conflicts: isAdmin ? await this.conflicts(organizationId) : null,
    };
  }

  private async conflicts(
    organizationId: string,
  ): Promise<WitnessStatus['conflicts']> {
    const phones = await this.prisma.ledgerWitness.groupBy({
      by: ['userId'],
      where: { organizationId, conflict: true },
      _max: { seenAt: true },
    });
    const times = phones.flatMap(({ _max }) => _max.seenAt?.getTime() ?? []);
    return {
      phones: phones.length,
      lastAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
    };
  }

  private async readUpTo(user: AuthUser, size: number): Promise<RegisterTree> {
    const register = await this.trees.read(user.organizationId);
    if (size > register.size) {
      throw new ConflictException('The register has fewer entries.');
    }
    return register;
  }

  private sign(
    { organizationId }: AuthUser,
    { tree, readAt }: RegisterTree,
    size: number,
    format: TreeHeadFormat,
  ): TreeHead {
    const unsigned = {
      format,
      organizationId,
      size,
      root: toHex(tree.root(size)),
      issuedAt: readAt.toISOString(),
      publicKey: this.signer.publicKey,
    };
    const signature = this.signer.sign(treeHeadMessage(unsigned));
    return { ...unsigned, signature };
  }
}
