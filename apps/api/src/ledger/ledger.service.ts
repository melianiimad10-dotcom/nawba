import { Injectable } from '@nestjs/common';
import {
  CHECKPOINT_FORMAT,
  LEDGER_FORMAT,
  RECEIPT_FORMAT,
  type LedgerCheckpoint,
  type LedgerProof,
  type LedgerProofPage,
  type LedgerPublicKey,
  type LedgerReceipt,
  type LedgerVerification,
  type ReceiptCheck,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import {
  GENESIS_HASH,
  isLedgerRowIntact,
  parseLedgerPayload,
  type LedgerEvent,
  type LedgerRow,
} from './ledger.format';
import { checkLiveEntry, checkReceipt } from './ledger.receipts';
import { LedgerSigner } from './ledger.signer';
import { verifyLedger } from './ledger.verifier';

const PROOFS_PAGE_SIZE = 20;

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly signer: LedgerSigner,
  ) {}

  /** Re-read and check the caller's whole organization chain. */
  verify(user: AuthUser): Promise<LedgerVerification> {
    return verifyLedger(this.prisma, user.organizationId);
  }

  /** Sign the current head; an empty chain is attested as sequence 0. */
  async checkpoint(user: AuthUser): Promise<LedgerCheckpoint> {
    const head = await this.prisma.attendanceLedger.findFirst({
      where: { organizationId: user.organizationId },
      orderBy: { seq: 'desc' },
      select: { seq: true, hash: true },
    });
    return this.signer.checkpoint(
      user.organizationId,
      head ?? { seq: 0, hash: GENESIS_HASH },
      new Date(),
    );
  }

  /** List the caller's own entries, newest first, each with its proof. */
  async mine(user: AuthUser, page: number): Promise<LedgerProofPage> {
    const { organizationId, employeeId } = user;
    if (!employeeId) {
      return { items: [], total: 0, page, pageSize: PROOFS_PAGE_SIZE };
    }
    const where = { organizationId, employeeId };
    const [total, rows] = await Promise.all([
      this.prisma.attendanceLedger.count({ where }),
      this.prisma.attendanceLedger.findMany({
        where,
        orderBy: { seq: 'desc' },
        skip: (page - 1) * PROOFS_PAGE_SIZE,
        take: PROOFS_PAGE_SIZE,
      }),
    ]);
    const events = await this.prisma.attendanceEvent.findMany({
      where: { organizationId, id: { in: rows.map((row) => row.eventId) } },
    });
    const eventsById = new Map(events.map((event) => [event.id, event]));
    return {
      items: rows.map((row) => this.toProof(row, eventsById.get(row.eventId))),
      total,
      page,
      pageSize: PROOFS_PAGE_SIZE,
    };
  }

  /** Check a receipt supplied by the caller. */
  check(receipt: LedgerReceipt, user: AuthUser): Promise<ReceiptCheck> {
    return checkReceipt(this.prisma, this.signer, receipt, user);
  }

  /** Public data needed to verify receipts without this server. */
  publicKey(): LedgerPublicKey {
    return {
      algorithm: 'Ed25519',
      publicKey: this.signer.publicKey,
      formats: {
        ledger: LEDGER_FORMAT,
        receipt: RECEIPT_FORMAT,
        checkpoint: CHECKPOINT_FORMAT,
      },
    };
  }

  private toProof(
    row: LedgerRow & { backfilled: boolean; createdAt: Date },
    event: LedgerEvent | undefined,
  ): LedgerProof {
    const recorded = parseLedgerPayload(row.payload);
    return {
      seq: row.seq,
      type: (recorded?.type ?? null) as LedgerProof['type'],
      source: (recorded?.source ?? null) as LedgerProof['source'],
      occurredAt: recorded?.occurredAt ?? null,
      recordedAt: row.createdAt.toISOString(),
      backfilled: row.backfilled,
      check: checkLiveEntry(row, event),
      receipt: isLedgerRowIntact(row) ? this.signer.receipt(row) : null,
    };
  }
}
