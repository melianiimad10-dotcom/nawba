import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createPrivateKey,
  createPublicKey,
  hkdfSync,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto';
import {
  CHECKPOINT_FORMAT,
  RECEIPT_FORMAT,
  type LedgerCheckpoint,
  type LedgerReceipt,
} from '@nawba/shared';

const MIN_SECRET_LENGTH = 32;
/** Separates this key from every other use of the same secret. */
const KEY_INFO = 'nawba-ledger-ed25519-v1';
/** DER header of an Ed25519 private key; the 32-byte seed follows. */
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const RAW_KEY_LENGTH = 32;

type UnsignedCheckpoint = Omit<LedgerCheckpoint, 'signature'>;

/** Text covered by a receipt signature. The first line fixes its meaning. */
export function receiptMessage(hash: string): string {
  return `${RECEIPT_FORMAT}\n${hash}`;
}

/** Text covered by a checkpoint signature: every other field, one per line. */
export function checkpointMessage(checkpoint: UnsignedCheckpoint): string {
  return [
    checkpoint.format,
    checkpoint.organizationId,
    String(checkpoint.seq),
    checkpoint.hash,
    checkpoint.issuedAt,
    checkpoint.publicKey,
  ].join('\n');
}

/** Holds the Ed25519 key that signs receipts and checkpoints. */
@Injectable()
export class LedgerSigner {
  private readonly privateKey: KeyObject;
  private readonly verifyKey: KeyObject;
  /** Raw 32-byte public key, base64. */
  readonly publicKey: string;

  constructor(config: ConfigService) {
    const dedicated = config.get<string>('LEDGER_SIGNING_KEY')?.trim();
    const secret = dedicated || config.getOrThrow<string>('JWT_SECRET');
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new Error(
        'LEDGER_SIGNING_KEY (or JWT_SECRET) must be at least 32 characters.',
      );
    }
    if (!dedicated) {
      new Logger(LedgerSigner.name).warn(
        'LEDGER_SIGNING_KEY is not set: changing JWT_SECRET will also change the receipt key.',
      );
    }

    const seed = Buffer.from(
      hkdfSync('sha256', secret, '', KEY_INFO, RAW_KEY_LENGTH),
    );
    this.privateKey = createPrivateKey({
      key: Buffer.concat([PKCS8_PREFIX, seed]),
      format: 'der',
      type: 'pkcs8',
    });
    this.verifyKey = createPublicKey(this.privateKey);
    this.publicKey = this.verifyKey
      .export({ format: 'der', type: 'spki' })
      .subarray(-RAW_KEY_LENGTH)
      .toString('base64');
  }

  /** Issue the proof of one intact entry. */
  receipt(entry: {
    payload: string;
    prevHash: string;
    hash: string;
  }): LedgerReceipt {
    return {
      format: RECEIPT_FORMAT,
      payload: entry.payload,
      prevHash: entry.prevHash,
      hash: entry.hash,
      signature: this.sign(receiptMessage(entry.hash)),
      publicKey: this.publicKey,
    };
  }

  /** Sign the head of a chain at a given time. */
  checkpoint(
    organizationId: string,
    head: { seq: number; hash: string },
    issuedAt: Date,
  ): LedgerCheckpoint {
    const unsigned: UnsignedCheckpoint = {
      format: CHECKPOINT_FORMAT,
      organizationId,
      seq: head.seq,
      hash: head.hash,
      issuedAt: issuedAt.toISOString(),
      publicKey: this.publicKey,
    };
    return { ...unsigned, signature: this.sign(checkpointMessage(unsigned)) };
  }

  /** Verify a receipt with our own key; the embedded key is never trusted. */
  verifyReceipt(receipt: LedgerReceipt): boolean {
    return verify(
      null,
      Buffer.from(receiptMessage(receipt.hash), 'utf8'),
      this.verifyKey,
      Buffer.from(receipt.signature, 'base64'),
    );
  }

  /** Each message starts with its own format line, so signatures cannot be swapped. */
  sign(message: string): string {
    return sign(null, Buffer.from(message, 'utf8'), this.privateKey).toString(
      'base64',
    );
  }
}
