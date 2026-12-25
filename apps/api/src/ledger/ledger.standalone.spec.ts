import { spawnSync } from 'node:child_process';
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import type { LedgerReceipt } from '@nawba/shared';
import { ledgerEntryHash } from './ledger.format';
import { ledgerEvent, ledgerRow, testSigner } from './ledger.test-helpers';

const ROOT = resolve(__dirname, '../../../..');
const HTML = readFileSync(
  join(ROOT, 'apps/web/public/verify-receipt.html'),
  'utf8',
);

interface Verifier {
  sha256Hex(bytes: Uint8Array): string;
  sha512Hex(bytes: Uint8Array): string;
  verifyEd25519(
    message: Uint8Array,
    signature: Uint8Array,
    publicKey: Uint8Array,
  ): boolean;
  checkReceipt(text: string, trustedKey: string): { status: string };
}

/** Run the page's own verification script, exactly as shipped. */
function loadVerifier(): Verifier {
  const script = /<script id="verifier-core">([\s\S]*?)<\/script>/.exec(HTML);
  const context = createContext({ TextEncoder, atob, btoa });
  runInContext(script![1], context);
  return runInContext('NawbaVerifier', context) as Verifier;
}

const verifier = loadVerifier();
const signer = testSigner();
const receipt = signer.receipt(ledgerRow(ledgerEvent()));
const otherKey = testSigner().publicKey;

function edited(): LedgerReceipt {
  return { ...receipt, payload: receipt.payload.replace('07:02', '06:02') };
}

function rehashed(): LedgerReceipt {
  const copy = edited();
  return { ...copy, hash: ledgerEntryHash(copy.prevHash, copy.payload) };
}

describe('verify-receipt.html', () => {
  it('matches node:crypto for SHA-256 and SHA-512 around block limits', () => {
    for (const length of [0, 1, 55, 56, 63, 64, 111, 112, 127, 128, 500]) {
      const bytes = randomBytes(length);
      const digest = (name: string) =>
        createHash(name).update(bytes).digest('hex');
      expect(verifier.sha256Hex(bytes)).toBe(digest('sha256'));
      expect(verifier.sha512Hex(bytes)).toBe(digest('sha512'));
    }
  });

  it('matches node:crypto for Ed25519 and rejects any flipped bit', () => {
    for (let round = 0; round < 8; round += 1) {
      const { privateKey, publicKey } = generateKeyPairSync('ed25519');
      const key = publicKey
        .export({ format: 'der', type: 'spki' })
        .subarray(-32);
      const message = randomBytes(20 * round);
      const signature = sign(null, message, privateKey);
      const flipped = Buffer.from(signature);
      flipped[round * 8] ^= 1 << round;

      expect(verifier.verifyEd25519(message, signature, key)).toBe(true);
      expect(verifier.verifyEd25519(message, flipped, key)).toBe(false);
      expect(verifier.verifyEd25519(randomBytes(33), signature, key)).toBe(
        false,
      );
      expect(verifier.verifyEd25519(message, signature, randomBytes(32))).toBe(
        false,
      );
    }
  });

  it.each<[string, string, string]>([
    ['valid', JSON.stringify(receipt), ` ${signer.publicKey}\n`],
    ['unconfirmed', JSON.stringify(receipt), ''],
    ['other_key', JSON.stringify(receipt), otherKey],
    ['bad_trusted_key', JSON.stringify(receipt), 'abc'],
    ['bad_hash', JSON.stringify(edited()), signer.publicKey],
    ['bad_signature', JSON.stringify(rehashed()), signer.publicKey],
    ['malformed', '{', ''],
    ['malformed', 'null', ''],
    ['malformed', JSON.stringify({ ...receipt, signature: 'x' }), ''],
    ['malformed', JSON.stringify({ ...receipt, payload: 'x' }), ''],
  ])('answers %s', (status, text, key) => {
    expect(verifier.checkReceipt(text, key).status).toBe(status);
  });

  it('is self-contained and never writes untrusted HTML', () => {
    expect(HTML).toContain("default-src 'none'");
    expect(HTML).not.toMatch(/\b(src|href)=|fetch\(|XMLHttpRequest|import\(/);
    expect(HTML).not.toMatch(
      /innerHTML|outerHTML|insertAdjacentHTML|document\.write/,
    );
  });
});

describe('verify-receipt.mjs', () => {
  const directory = mkdtempSync(join(tmpdir(), 'nawba-receipt-'));
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  function run(document: unknown, ...args: string[]) {
    const file = join(directory, 'document.json');
    writeFileSync(file, JSON.stringify(document));
    const script = join(ROOT, 'scripts/verify-receipt.mjs');
    return spawnSync(process.execPath, [script, file, ...args], {
      encoding: 'utf8',
    });
  }

  it('accepts a receipt, and says when the signer is not confirmed', () => {
    const trusted = run(receipt, '--public-key', signer.publicKey);
    expect(trusted).toMatchObject({ status: 0, stderr: '' });
    expect(trusted.stdout).toContain('2026-12-20T07:02:03.045Z');

    const alone = run(receipt);
    expect(alone.status).toBe(0);
    expect(alone.stderr).toContain('Signer not confirmed');
  });

  it('rejects altered, rehashed, and foreign receipts', () => {
    const cases = [
      run(edited()),
      run(rehashed()),
      run(receipt, '--public-key', otherKey),
      run({ format: 'other' }),
      run(null),
    ];
    for (const { status, stderr } of cases) {
      expect(status).toBe(1);
      expect(stderr).toMatch(/^INVALID: /);
    }
  });

  it('checks a checkpoint', () => {
    const head = { seq: 3, hash: 'd'.repeat(64) };
    const checkpoint = signer.checkpoint('org-1', head, new Date());
    const key = ['--public-key', signer.publicKey];
    expect(run(checkpoint, ...key).status).toBe(0);
    expect(run({ ...checkpoint, seq: 2 }, ...key).status).toBe(1);
  });
});
