import { createPublicKey, randomBytes, verify } from 'node:crypto';
import { checkpointMessage } from './ledger.signer';
import { ledgerEvent, ledgerRow, testSigner } from './ledger.test-helpers';

const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function verifyWithRawKey(message: string, signature: string, key: string) {
  const publicKey = createPublicKey({
    key: Buffer.concat([SPKI_PREFIX, Buffer.from(key, 'base64')]),
    format: 'der',
    type: 'spki',
  });
  return verify(
    null,
    Buffer.from(message),
    publicKey,
    Buffer.from(signature, 'base64'),
  );
}

describe('LedgerSigner', () => {
  const head = { seq: 12, hash: 'b'.repeat(64) };

  it('derives the same key from the same secret only', () => {
    const secret = randomBytes(32).toString('hex');
    const first = testSigner({ LEDGER_SIGNING_KEY: secret });
    expect(testSigner({ LEDGER_SIGNING_KEY: secret }).publicKey).toBe(
      first.publicKey,
    );
    expect(testSigner().publicKey).not.toBe(first.publicKey);
    expect(Buffer.from(first.publicKey, 'base64')).toHaveLength(32);
  });

  it('falls back to JWT_SECRET when the dedicated key is empty', () => {
    const secret = randomBytes(32).toString('hex');
    const settings = { LEDGER_SIGNING_KEY: ' ', JWT_SECRET: secret };
    expect(testSigner(settings).publicKey).toBe(
      testSigner({ JWT_SECRET: secret }).publicKey,
    );
  });

  it('refuses a short secret', () => {
    expect(() => testSigner({ LEDGER_SIGNING_KEY: 'short' })).toThrow(
      'at least 32 characters',
    );
  });

  it('issues receipts that a third party can verify', () => {
    const signer = testSigner();
    const receipt = signer.receipt(ledgerRow(ledgerEvent()));
    expect(signer.verifyReceipt(receipt)).toBe(true);
    expect(
      verifyWithRawKey(
        `nawba-receipt-v1\n${receipt.hash}`,
        receipt.signature,
        receipt.publicKey,
      ),
    ).toBe(true);
    // The prefix prevents the signature from being reused for a bare hash.
    expect(
      verifyWithRawKey(receipt.hash, receipt.signature, receipt.publicKey),
    ).toBe(false);
  });

  it('covers every checkpoint field with the signature', () => {
    const checkpoint = testSigner().checkpoint(
      'org-1',
      head,
      new Date('2026-12-22T10:00:00.000Z'),
    );
    const { signature, publicKey } = checkpoint;
    const check = (value: typeof checkpoint) =>
      verifyWithRawKey(checkpointMessage(value), signature, publicKey);

    expect(check(checkpoint)).toBe(true);
    expect(check({ ...checkpoint, organizationId: 'org-2' })).toBe(false);
    expect(check({ ...checkpoint, seq: 11 })).toBe(false);
    expect(check({ ...checkpoint, hash: 'c'.repeat(64) })).toBe(false);
    expect(check({ ...checkpoint, issuedAt: '2026-12-23T10:00:00.000Z' })).toBe(
      false,
    );
    expect(check({ ...checkpoint, publicKey: 'x' })).toBe(false);
  });
});
