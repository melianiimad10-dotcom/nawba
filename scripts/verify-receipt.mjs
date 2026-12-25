#!/usr/bin/env node
/**
 * Verify a Nawba receipt or checkpoint without the server, the database, or
 * any dependency. Exit code: 0 valid, 1 invalid or unreadable.
 *
 *   node scripts/verify-receipt.mjs receipt.json [--public-key BASE64]
 *
 * Without --public-key the signature is checked with the key written in the
 * file itself, which shows integrity but not who signed it.
 */
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const SHA256_HEX = /^[0-9a-f]{64}$/;
const PAYLOAD_LINES = [
  'format',
  'organization',
  'sequence',
  'event',
  'employee',
  'branch',
  'type',
  'source',
  'occurred at',
  'created at',
  'created by',
  'device digest',
  'reason digest',
];

/** Decode strict base64 of an exact length, or explain what is wrong. */
function decode(value, length, name) {
  const bytes = Buffer.from(typeof value === 'string' ? value : '', 'base64');
  if (bytes.length !== length || bytes.toString('base64') !== value) {
    throw new Error(`${name} is not ${length} bytes of base64`);
  }
  return bytes;
}

function requireHash(value, name) {
  if (typeof value !== 'string' || !SHA256_HEX.test(value)) {
    throw new Error(`${name} is not a SHA-256 value`);
  }
}

/** Check a receipt's content hash, then return what its signature covers. */
function receiptMessage(receipt) {
  requireHash(receipt.prevHash, 'prevHash');
  requireHash(receipt.hash, 'hash');
  const lines = String(receipt.payload).split('\n');
  if (lines.length !== PAYLOAD_LINES.length || lines[0] !== 'nawba-ledger-v1') {
    throw new Error('the payload is not in nawba-ledger-v1 format');
  }
  const computed = createHash('sha256')
    .update(`${receipt.prevHash}\n${receipt.payload}`, 'utf8')
    .digest('hex');
  if (computed !== receipt.hash) {
    throw new Error('the content does not match its hash: it was edited');
  }
  return `${receipt.format}\n${receipt.hash}`;
}

function checkpointMessage(checkpoint) {
  requireHash(checkpoint.hash, 'hash');
  const { format, organizationId, seq, hash, issuedAt, publicKey } = checkpoint;
  const oneLine = /^[\w:.-]+$/;
  if (
    !Number.isInteger(seq) ||
    ![organizationId, issuedAt].every(
      (value) => typeof value === 'string' && oneLine.test(value),
    )
  ) {
    throw new Error('the checkpoint has an unexpected field');
  }
  return [format, organizationId, seq, hash, issuedAt, publicKey].join('\n');
}

/** Throw unless the document is authentic for its (or the trusted) key. */
function verifyDocument(document, trustedKey) {
  const messages = {
    'nawba-receipt-v1': receiptMessage,
    'nawba-checkpoint-v1': checkpointMessage,
  };
  const describe = Object.hasOwn(messages, document?.format ?? '')
    ? messages[document.format]
    : null;
  if (!describe) throw new Error('this is not a Nawba receipt or checkpoint');

  const message = describe(document);
  const rawKey = decode(document.publicKey, 32, 'publicKey');
  if (trustedKey && !decode(trustedKey, 32, '--public-key').equals(rawKey)) {
    throw new Error('it was signed with a key other than the trusted one');
  }
  const key = createPublicKey({
    key: Buffer.concat([SPKI_PREFIX, rawKey]),
    format: 'der',
    type: 'spki',
  });
  const signature = decode(document.signature, 64, 'signature');
  if (!verify(null, Buffer.from(message, 'utf8'), key, signature)) {
    throw new Error('the signature is wrong');
  }
}

/** Printable summary; control characters cannot reach the terminal. */
function summary(document) {
  const rows =
    document.format === 'nawba-receipt-v1'
      ? document.payload
          .split('\n')
          .map((value, index) => [PAYLOAD_LINES[index], value])
      : ['organizationId', 'seq', 'hash', 'issuedAt'].map((name) => [
          name,
          document[name],
        ]);
  return rows
    .map(([name, value]) => `  ${name.padEnd(14)} ${JSON.stringify(value)}`)
    .join('\n');
}

function readArguments(args) {
  const files = [];
  let trustedKey;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--public-key') {
      index += 1;
      trustedKey = args[index];
      if (!trustedKey) throw new Error('--public-key needs a value');
    } else {
      files.push(args[index]);
    }
  }
  if (files.length !== 1) {
    throw new Error(
      'usage: node scripts/verify-receipt.mjs FILE [--public-key BASE64]',
    );
  }
  return { file: files[0], trustedKey };
}

try {
  const { file, trustedKey } = readArguments(process.argv.slice(2));
  const document = JSON.parse(readFileSync(file, 'utf8'));
  verifyDocument(document, trustedKey);
  process.stdout.write(`VALID\n${summary(document)}\n`);
  if (!trustedKey) {
    process.stderr.write(
      `Signer not confirmed. Compare this key with the one you trust, or pass it with --public-key:\n  ${document.publicKey}\n`,
    );
  }
} catch (error) {
  process.stderr.write(`INVALID: ${error.message}\n`);
  process.exitCode = 1;
}
