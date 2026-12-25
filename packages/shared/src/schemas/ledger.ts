import { z } from 'zod';
import type { AttendanceEventType, AttendanceSource } from './attendance';
import type { PagedResult } from '../types/workforce';

/** First line of every ledger payload; bump it when the format changes. */
export const LEDGER_FORMAT = 'nawba-ledger-v1';
/** First line of the string signed for a receipt; the entry hash follows. */
export const RECEIPT_FORMAT = 'nawba-receipt-v1';
/** First line of the string signed for a checkpoint. */
export const CHECKPOINT_FORMAT = 'nawba-checkpoint-v1';

const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/**
 * Proof handed to an employee for one attendance event. It contains no name:
 * the payload lists identifiers, the event type, and its timestamps.
 */
export const ledgerReceiptSchema = z
  .object({
    format: z.literal(RECEIPT_FORMAT),
    payload: z.string().min(1).max(2000),
    prevHash: sha256Hex,
    hash: sha256Hex,
    /** Ed25519 signature of `nawba-receipt-v1\n<hash>`, base64. */
    signature: z.string().min(1).max(200),
    /** Raw 32-byte Ed25519 public key, base64. */
    publicKey: z.string().min(1).max(100),
  })
  .strict();
export type LedgerReceipt = z.infer<typeof ledgerReceiptSchema>;

export type LedgerIssueKind =
  | 'event_modified'
  | 'event_deleted'
  | 'event_unrecorded'
  | 'entry_modified'
  | 'chain_broken'
  | 'entry_missing';

export interface LedgerIssue {
  kind: LedgerIssueKind;
  seq: number | null;
  eventId: string | null;
  employeeName: string | null;
  /** Fields whose live value differs from the recorded one. */
  changes: { field: string; recorded: string; current: string }[];
}

export interface LedgerVerification {
  ok: boolean;
  checkedAt: string;
  entries: number;
  /** Entries created when the ledger was installed over existing data. */
  backfilled: number;
  head: { seq: number; hash: string } | null;
  issueCount: number;
  /** Capped list; `issueCount` holds the real total. */
  issues: LedgerIssue[];
}

/** Signed snapshot of the chain head, meant to be stored outside Nawba. */
export interface LedgerCheckpoint {
  format: typeof CHECKPOINT_FORMAT;
  organizationId: string;
  seq: number;
  hash: string;
  issuedAt: string;
  signature: string;
  publicKey: string;
}

export type ReceiptCheckStatus =
  | 'valid'
  | 'bad_hash'
  | 'bad_signature'
  | 'unknown_key'
  | 'entry_missing'
  | 'entry_changed'
  | 'event_changed'
  | 'event_deleted';

export interface ReceiptCheck {
  status: ReceiptCheckStatus;
  changes: LedgerIssue['changes'];
}

/** One line of the "my proofs" list, checked against the live event. */
export interface LedgerProof {
  seq: number;
  type: AttendanceEventType | null;
  source: AttendanceSource | null;
  /** As recorded in the ledger, not as they are now; null if unreadable. */
  occurredAt: string | null;
  recordedAt: string;
  backfilled: boolean;
  check: ReceiptCheck;
  /** Null when the entry itself was altered: Nawba never signs such an entry. */
  receipt: LedgerReceipt | null;
}

export type LedgerProofPage = PagedResult<LedgerProof>;

export const ledgerProofsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type LedgerProofsQuery = z.infer<typeof ledgerProofsQuerySchema>;

/** Public data a third party needs to verify receipts alone. */
export interface LedgerPublicKey {
  algorithm: 'Ed25519';
  /** Raw 32-byte key, base64. */
  publicKey: string;
  formats: { ledger: string; receipt: string; checkpoint: string };
}
