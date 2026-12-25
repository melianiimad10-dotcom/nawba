#!/usr/bin/env node
/**
 * Check a Nawba witness file without the server, the database, or any
 * dependency. It accepts an evidence file, or one or two saved states.
 *
 *   node scripts/verify-witness.mjs FILE [FILE] [--public-key BASE64]
 *
 * Exit code: 0 the signed states contradict each other (or, for one saved
 * state, its signature is right); 2 authentic but no contradiction is proven
 * by the files alone; 1 altered, unreadable, or signed with another key.
 */
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const EVIDENCE = 'nawba-witness-evidence-v1';
const HEAD = 'nawba-tree-head-v1';
const ROOT = 'nawba-tree-root-v1';
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const HASH = /^[0-9a-f]{64}$/;
const FIELDS = {
  organizationId: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/,
  root: HASH,
  issuedAt: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
};

function decode(value, length, name) {
  const bytes = Buffer.from(typeof value === 'string' ? value : '', 'base64');
  if (bytes.length !== length || bytes.toString('base64') !== value) {
    throw new Error(`${name} is not ${length} bytes of base64`);
  }
  return bytes;
}

/** Throw unless the state is well formed and signed by the key it names. */
function requireAuthentic(state, name) {
  if (state?.format !== HEAD && state?.format !== ROOT) {
    throw new Error(`${name} is not a signed state of a Nawba register`);
  }
  for (const [field, pattern] of Object.entries(FIELDS)) {
    if (typeof state[field] !== 'string' || !pattern.test(state[field])) {
      throw new Error(`${name} has a wrong ${field}`);
    }
  }
  if (!Number.isInteger(state.size) || state.size < 0) {
    throw new Error(`${name} has a wrong size`);
  }
  const key = createPublicKey({
    key: Buffer.concat([SPKI_PREFIX, decode(state.publicKey, 32, 'publicKey')]),
    format: 'der',
    type: 'spki',
  });
  const { format, organizationId, size, root, issuedAt, publicKey } = state;
  const message = [format, organizationId, size, root, issuedAt, publicKey];
  const signature = decode(state.signature, 64, 'signature');
  if (!verify(null, Buffer.from(message.join('\n'), 'utf8'), key, signature)) {
    throw new Error(`${name} does not carry a valid signature`);
  }
}

const nodeHash = (left, right) =>
  createHash('sha256').update(Buffer.of(1)).update(left).update(right).digest();

/** RFC 9162, section 2.1.4.2, for 0 < small.size < large.size. */
function isExtension(small, large, proof) {
  const items = proof.map((item) => Buffer.from(item, 'hex'));
  const [oldGoal, newGoal] = [small, large].map(({ root }) =>
    Buffer.from(root, 'hex'),
  );
  if (items.length === 0) return false;
  let [first, second] = [small.size - 1, large.size - 1];
  const next = () => {
    first = Math.floor(first / 2);
    second = Math.floor(second / 2);
  };
  while (first % 2 === 1) next();
  // A small tree that is one complete subtree is its own starting point.
  if (first === 0) items.unshift(oldGoal);
  let [oldRoot, newRoot] = [items[0], items[0]];
  for (const item of items.slice(1)) {
    if (second === 0) return false;
    if (first % 2 === 1 || first === second) {
      oldRoot = nodeHash(item, oldRoot);
      newRoot = nodeHash(item, newRoot);
      while (first % 2 === 0 && first !== 0) next();
    } else {
      newRoot = nodeHash(newRoot, item);
    }
    next();
  }
  return second === 0 && oldRoot.equals(oldGoal) && newRoot.equals(newGoal);
}

/** Say why two states of one signer cannot both be true, or null. */
function contradiction(one, two) {
  if (one.size === two.size && one.root !== two.root) {
    return `two different registers were signed for the same ${one.size} entries`;
  }
  if (one.format !== HEAD || two.format !== HEAD) return null;
  const [older, newer] = one.issuedAt < two.issuedAt ? [one, two] : [two, one];
  return older.issuedAt < newer.issuedAt && newer.size < older.size
    ? `the register went from ${older.size} to ${newer.size} entries`
    : null;
}

function findContradiction(states) {
  for (const [index, one] of states.entries()) {
    for (const two of states.slice(index + 1)) {
      const reason = contradiction(one, two);
      if (reason) return reason;
    }
  }
  return null;
}

/** What the server's own proof says, when the file has one to read. */
function proofRemark({ kept, received, proof }) {
  if (!Array.isArray(proof) || kept.size === received.size) return '';
  if (!proof.every((item) => HASH.test(item))) {
    throw new Error('the proof is not a list of hashes');
  }
  const [small, large] =
    kept.size < received.size ? [kept, received] : [received, kept];
  if (small.size > 0 && isExtension(small, large, proof)) {
    throw new Error('the proof links both states: nothing was contradicted');
  }
  return 'The proof in the file does not link both states. It is not signed: ask the server for a new one to confirm.\n';
}

function readStates(documents) {
  const [first] = documents;
  if (documents.length === 1 && first?.format === EVIDENCE) {
    const { kept, received, counter } = first;
    return { evidence: first, states: [kept, received, counter].filter(Boolean) };
  }
  return { evidence: null, states: documents };
}

function requireKeys(states, evidence, trustedKey) {
  const key = trustedKey ?? evidence?.publicKey ?? states[0].publicKey;
  if (evidence?.kind === 'key_changed') {
    if (states[0].publicKey !== key) {
      throw new Error('the kept state was signed with another key');
    }
    return;
  }
  if (states.some(({ publicKey }) => publicKey !== key)) {
    throw new Error('a state was signed with a key other than the trusted one');
  }
}

/** Examine the documents; returns the exit code and the text to print. */
function examine(documents, trustedKey) {
  const { evidence, states } = readStates(documents);
  const forged = evidence?.kind === 'bad_signature';
  const signed = forged ? [evidence.kept] : states;
  signed.forEach((state, index) => requireAuthentic(state, `state ${index + 1}`));
  requireKeys(signed, evidence, trustedKey);
  if (new Set(states.map((state) => state.organizationId)).size > 1) {
    throw new Error('the states belong to different companies');
  }
  if (documents.length === 1 && !evidence) return [0, 'AUTHENTIC STATE\n'];
  if (forged) {
    return [2, 'NOT PROVEN: the received state is not signed, so anybody could have written it.\n'];
  }
  if (evidence?.kind === 'key_changed') {
    return [2, 'NOT PROVEN: both states are signed, with different keys. The company must explain the change.\n'];
  }
  const reason = findContradiction(states);
  if (reason) return [0, `CONTRADICTION PROVEN: ${reason}.\n`];
  const remark = evidence ? proofRemark(evidence) : '';
  return [2, `NOT PROVEN by these files alone: the signatures are right.\n${remark}`];
}

const describe = ({ size, root, issuedAt }) =>
  `  ${issuedAt}  ${String(size).padStart(8)} entries  ${root}`;

function readArguments(args) {
  const position = args.indexOf('--public-key');
  const trustedKey = position < 0 ? undefined : args[position + 1];
  const files =
    position < 0 ? args : args.filter((_, i) => i < position || i > position + 1);
  if (files.length < 1 || files.length > 2 || (position >= 0 && !trustedKey)) {
    throw new Error(
      'usage: node scripts/verify-witness.mjs FILE [FILE] [--public-key BASE64]',
    );
  }
  return { files, trustedKey };
}

try {
  const { files, trustedKey } = readArguments(process.argv.slice(2));
  const documents = files.map((file) => JSON.parse(readFileSync(file, 'utf8')));
  const [code, text] = examine(documents, trustedKey);
  const { states } = readStates(documents);
  process.stdout.write(`${text}${states.map(describe).join('\n')}\n`);
  if (!trustedKey) {
    process.stderr.write(
      `Signer not confirmed. Compare this key with the one you trust, or pass it with --public-key:\n  ${states[0].publicKey}\n`,
    );
  }
  process.exitCode = code;
} catch (error) {
  process.stderr.write(`INVALID: ${error.message}\n`);
  process.exitCode = 1;
}
