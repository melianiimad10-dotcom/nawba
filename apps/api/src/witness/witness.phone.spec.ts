import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  checkRegister,
  compareWithColleague,
  comparisonCode,
  EMPTY_RECORD,
  headToQr,
  parseComparison,
  startAgain,
  verifyTreeHead,
  type WitnessRecord,
} from '@nawba/shared';
import { testSigner } from '../ledger/ledger.test-helpers';
import { FakeRegister, ORGANIZATION } from './witness.test-helpers';

const NOW = '2026-12-24T09:00:00.000Z';
const SCRIPT = resolve(__dirname, '../../../../scripts/verify-witness.mjs');
const check = (record: WitnessRecord, server: FakeRegister) =>
  checkRegister(record, ORGANIZATION, server, NOW);

/** A phone that already saw this register once. */
async function visited(server: FakeRegister): Promise<WitnessRecord> {
  return (await check(EMPTY_RECORD, server)).record;
}

const folder = mkdtempSync(join(tmpdir(), 'nawba-witness-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function runScript(documents: unknown[], ...options: string[]) {
  const files = documents.map((document, index) => {
    const file = join(folder, `${index}.json`);
    writeFileSync(file, JSON.stringify(document));
    return file;
  });
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [SCRIPT, ...files, ...options],
    { encoding: 'utf8' },
  );
  return { status, output: stdout + stderr };
}

describe('the check made by the phone', () => {
  it('trusts the first key, then accepts ordinary growth', async () => {
    const server = new FakeRegister(['a', 'b', 'c']);
    const first = await check(EMPTY_RECORD, server);
    expect(first.result).toBe('first');
    expect((await check(first.record, server)).result).toBe('unchanged');
    for (const entry of ['d', 'e', 'f']) server.add(entry);
    const grown = await check(first.record, server);
    expect(grown.result).toBe('grown');
    expect(grown.record.kept).toMatchObject({ since: NOW, head: { size: 6 } });
  });

  it('starts from an empty register', async () => {
    const server = new FakeRegister([]);
    const record = await visited(server);
    server.add('a');
    expect((await check(record, server)).result).toBe('grown');
  });

  it.each([
    ['same size', ['a', 'X', 'c']],
    ['more entries', ['a', 'X', 'c', 'd', 'e']],
  ])('keeps the old state after a rewrite: %s', async (_, entries) => {
    const server = new FakeRegister(['a', 'b', 'c']);
    const before = await visited(server);
    server.rewrite(entries);
    const { result, record } = await check(before, server);
    expect(result).toBe('conflict');
    expect(record.kept).toEqual(before.kept);
    expect(record.conflict).toMatchObject({
      kind: 'rewritten',
      kept: before.kept!.head,
      received: { size: entries.length },
      counter: { size: 3 },
    });
    const proven = runScript(
      [record.conflict],
      '--public-key',
      server.signer.publicKey,
    );
    expect(proven.output).toContain('CONTRADICTION PROVEN');
    expect(proven.status).toBe(0);
    // Putting the data back does not silence the alarm.
    server.rewrite(['a', 'b', 'c']);
    expect((await check(record, server)).record).toBe(record);
  });

  it('reports a shorter register, but not a late answer', async () => {
    const server = new FakeRegister(['a', 'b', 'c']);
    const early = await server.head();
    server.add('d');
    const before = await visited(server);
    server.head = async () => early;
    const late = await check(before, server);
    expect(late.result).toBe('unchanged');
    expect(late.record.kept!.head.size).toBe(4);

    const restored = new FakeRegister(['a', 'b']);
    restored.signer = server.signer;
    const { record } = await check(before, restored);
    expect(record.conflict).toMatchObject({ kind: 'shrunk', kept: { size: 4 } });
    expect(runScript([record.conflict]).output).toContain('from 4 to 2 entries');
  });

  it('reports a new key and a wrong signature', async () => {
    const server = new FakeRegister(['a']);
    const before = await visited(server);
    const good = await server.head();
    server.head = async () => ({ ...good, size: 2 });
    const forged = (await check(before, server)).record.conflict;
    expect(forged!.kind).toBe('bad_signature');
    expect(runScript([forged]).status).toBe(2);

    const other = new FakeRegister(['a']);
    const changed = (await check(before, other)).record.conflict;
    expect(changed!.kind).toBe('key_changed');
    expect(runScript([changed]).status).toBe(2);
  });

  it('does not take a failure or another account for a contradiction', async () => {
    const server = new FakeRegister(['a', 'b']);
    const before = await visited(server);
    const elsewhere = await checkRegister(before, 'another', server, NOW);
    expect(elsewhere).toEqual({ result: 'account_changed', record: before });
    server.add('c');
    server.consistency = () => Promise.reject(new Error('offline'));
    await expect(check(before, server)).rejects.toThrow('offline');
  });

  it('archives the evidence when the person starts again', async () => {
    const server = new FakeRegister(['a']);
    const before = await visited(server);
    server.rewrite(['X']);
    const { record } = await check(before, server);
    const again = startAgain(record);
    expect(again).toMatchObject({ kept: null, conflict: null });
    expect(again.past).toEqual([record.conflict]);
    expect((await check(again, server)).result).toBe('first');
  });
});

describe('comparison with a colleague', () => {
  it('reads its own codes and refuses a typing mistake', async () => {
    const head = await new FakeRegister(['a', 'b']).head();
    expect(parseComparison(headToQr(head))).toEqual({ kind: 'head', head });
    // The scanner of the application only passes on texts of this shape.
    expect(headToQr(head)).toMatch(/^[\w-]+\.[\w-]+$/);
    const code = comparisonCode(head);
    expect(code).toMatch(/^2(-[0-9A-Z]{4}){6}$/);
    const typed = code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
    expect(parseComparison(typed)).toEqual({ kind: 'code', size: 2, code });
    const wrong = code[2] === 'A' ? 'B' : 'A';
    expect(parseComparison(`2-${wrong}${code.slice(3)}`)).toBeNull();
    expect(parseComparison(code.replace('2', '3'))).toBeNull();
  });

  it('accepts a phone that is behind or ahead', async () => {
    const server = new FakeRegister(['a', 'b', 'c']);
    const early = await server.head();
    const mine = await visited(server);
    server.add('d');
    server.add('e');
    const ahead = await server.head();
    const later = await visited(server);
    for (const [record, head] of [
      [mine, early],
      [mine, ahead],
      [later, early],
    ] as const) {
      for (const text of [headToQr(head), comparisonCode(head)]) {
        const { result } = await compareWithColleague(record, text, server, NOW);
        expect(result).toBe('same');
      }
    }
  });

  it('finds a server that shows two histories', async () => {
    const mine = new FakeRegister(['a', 'b', 'c']);
    const theirs = new FakeRegister(['a', 'X', 'c', 'd']);
    theirs.signer = mine.signer;
    const record = await visited(mine);
    mine.add('d');
    const head = await theirs.head();
    const compare = (text: string) =>
      compareWithColleague(record, text, mine, NOW);
    expect((await compare(comparisonCode(head))).result).toBe('different');
    const scanned = await compare(headToQr(head));
    expect(scanned.result).toBe('conflict');
    expect(scanned.record.conflict).toMatchObject({
      kind: 'split_view',
      kept: record.kept!.head,
      received: head,
    });
    expect(runScript([scanned.record.conflict]).status).toBe(0);
  });

  it('refuses invented codes without raising an alarm', async () => {
    const server = new FakeRegister(['a']);
    const record = await visited(server);
    const head = await server.head();
    const result = async (changes: object) => {
      const text = headToQr({ ...head, ...changes });
      return (await compareWithColleague(record, text, server, NOW)).result;
    };
    expect(await result({ size: 9 })).toBe('not_authentic');
    expect(await result({ organizationId: ORGANIZATION.replace('6', '7') })).toBe(
      'other_company',
    );
    const stranger = await new FakeRegister(['a']).head();
    expect(await result(stranger)).toBe('other_key');
  });
});

describe('verify-witness.mjs', () => {
  it('checks saved states and refuses altered ones', async () => {
    const server = new FakeRegister(['a', 'b']);
    const kept = await server.head();
    server.add('c');
    const next = await server.head();
    expect(runScript([kept]).output).toContain('AUTHENTIC STATE');
    expect(runScript([kept, next]).status).toBe(2);
    expect(runScript([{ ...kept, size: 7 }]).status).toBe(1);
    const other = testSigner().publicKey;
    expect(runScript([kept], '--public-key', other).status).toBe(1);
    expect(verifyTreeHead(kept, other)).toBe(false);
  });

  it('refuses evidence whose proof is in fact correct', async () => {
    for (const size of [1, 2, 3, 4, 5, 6]) {
      const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
      const server = new FakeRegister(entries.slice(0, size));
      const { kept } = await visited(server);
      entries.slice(size).forEach((entry) => server.add(entry));
      const { proof } = (await server.consistency(size, 9))!;
      const evidence = {
        format: 'nawba-witness-evidence-v1',
        kind: 'rewritten',
        publicKey: kept!.publicKey,
        kept: kept!.head,
        received: await server.head(),
        proof,
        counter: null,
      };
      expect(runScript([evidence]).output).toContain('nothing was contradicted');
      const cut = { ...evidence, proof: proof.slice(1) };
      expect(runScript([cut]).status).toBe(2);
    }
  });
});
