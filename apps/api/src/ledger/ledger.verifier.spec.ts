import { randomUUID } from 'node:crypto';
import { ledgerEntryHash } from './ledger.format';
import {
  ledgerChain,
  ledgerDatabase,
  ledgerEvent,
} from './ledger.test-helpers';
import { verifyLedger } from './ledger.verifier';

const organizationId = randomUUID();

function setup(length = 4) {
  const events = Array.from({ length }, () => ledgerEvent({ organizationId }));
  return { events, rows: ledgerChain(events) };
}

async function run({ events, rows }: ReturnType<typeof setup>) {
  const { prisma } = ledgerDatabase(rows, events);
  const report = await verifyLedger(prisma, organizationId);
  return { report, kinds: report.issues.map((i) => [i.kind, i.seq]) };
}

describe('verifyLedger', () => {
  it('accepts an intact chain and returns its head', async () => {
    const data = setup();
    data.rows[0].backfilled = true;
    const { report } = await run(data);
    expect(report).toMatchObject({
      ok: true,
      entries: 4,
      backfilled: 1,
      issueCount: 0,
      head: { seq: 4, hash: data.rows[3].hash },
    });
  });

  it('accepts an organization without attendance', async () => {
    const { report } = await run(setup(0));
    expect(report).toMatchObject({ ok: true, entries: 0, head: null });
  });

  it('reads every batch of a long chain', async () => {
    const data = setup(2001);
    data.events[2000].occurredAt = new Date(0);
    const { report, kinds } = await run(data);
    expect(report.entries).toBe(2001);
    expect(kinds).toEqual([['event_modified', 2001]]);
  });

  it('reports a modified event with both values and the employee', async () => {
    const data = setup();
    data.events[1] = {
      ...data.events[1],
      occurredAt: new Date('2026-12-20T07:45:00.000Z'),
    };
    const { report } = await run(data);
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual([
      {
        kind: 'event_modified',
        seq: 2,
        eventId: data.events[1].id,
        employeeName: `Employee ${data.events[1].employeeId}`,
        changes: [
          {
            field: 'occurredAt',
            recorded: '2026-12-20T07:02:03.045Z',
            current: '2026-12-20T07:45:00.000Z',
          },
        ],
      },
    ]);
  });

  it('reports a deleted event', async () => {
    const data = setup();
    data.events.splice(2, 1);
    expect((await run(data)).kinds).toEqual([['event_deleted', 3]]);
  });

  it('reports an event inserted without an entry', async () => {
    const data = setup();
    data.events.push(ledgerEvent({ organizationId }));
    expect((await run(data)).kinds).toEqual([['event_unrecorded', null]]);
  });

  it('reports an entry edited in place', async () => {
    const data = setup();
    const row = data.rows[1];
    row.payload = row.payload.replace('07:02:03.045', '07:45:00.000');
    const { report, kinds } = await run(data);
    expect(kinds).toEqual([['entry_modified', 2]]);
    expect(report.issues[0].changes[0].field).toBe('occurredAt');
  });

  it('reports the broken link after an entry was edited and rehashed', async () => {
    const data = setup();
    const row = data.rows[1];
    data.events[1].occurredAt = new Date('2026-12-20T07:45:00.000Z');
    row.payload = row.payload.replace('07:02:03.045', '07:45:00.000');
    row.hash = ledgerEntryHash(row.prevHash, row.payload);
    expect((await run(data)).kinds).toEqual([['chain_broken', 3]]);
  });

  it('reports a removed entry and the event left without proof', async () => {
    const data = setup();
    data.rows.splice(1, 1);
    expect((await run(data)).kinds).toEqual([
      ['entry_missing', 2],
      ['event_unrecorded', null],
    ]);
  });

  it('requires the chain to start from the genesis hash', async () => {
    const data = setup();
    data.rows.shift();
    data.events.shift();
    expect((await run(data)).kinds).toEqual([['entry_missing', 1]]);
  });

  it('caps the list but keeps the exact count, even for a huge gap', async () => {
    const data = setup(2);
    data.rows[1].seq = 2_000_000_000;
    const { report } = await run(data);
    expect(report.issues).toHaveLength(50);
    // Missing entries, plus the entry whose number contradicts its payload.
    expect(report.issueCount).toBe(2_000_000_000 - 2 + 1);
  });

  it('never reports success when a read fails', async () => {
    const { events, rows } = setup();
    const { db, prisma } = ledgerDatabase(rows, events);
    db.attendanceEvent.findMany.mockRejectedValueOnce(new Error('read failed'));
    await expect(verifyLedger(prisma, organizationId)).rejects.toThrow(
      'read failed',
    );
  });
});
