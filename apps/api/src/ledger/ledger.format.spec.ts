import { createHash } from 'node:crypto';
import {
  buildLedgerPayload,
  diffLedgerPayloads,
  isLedgerRowIntact,
  ledgerEntryHash,
  LEDGER_FIELDS,
  parseLedgerPayload,
} from './ledger.format';
import { ledgerEvent, ledgerRow } from './ledger.test-helpers';

const sha256 = (value: string) =>
  createHash('sha256').update(value, 'utf8').digest('hex');

describe('ledger payload', () => {
  it('writes one line per field, in the documented order', () => {
    const event = ledgerEvent();
    expect(buildLedgerPayload(event, 7).split('\n')).toEqual([
      'nawba-ledger-v1',
      event.organizationId,
      '7',
      event.id,
      event.employeeId,
      event.branchId,
      'check_in',
      'qr',
      '2026-12-20T07:02:03.045Z',
      '2026-12-20T07:02:04.000Z',
      '-',
      '-',
      '-',
    ]);
  });

  it('hashes free text so that it can neither add a line nor leak', () => {
    const reason = 'نسيت الهاتف\nnawba-ledger-v1\n😀';
    const payload = buildLedgerPayload(ledgerEvent({ reason }), 1);
    expect(payload.split('\n')).toHaveLength(LEDGER_FIELDS.length);
    expect(parseLedgerPayload(payload)?.reason).toBe(sha256(reason));
  });

  it('distinguishes an empty text from no text', () => {
    const payload = buildLedgerPayload(ledgerEvent({ reason: '' }), 1);
    expect(parseLedgerPayload(payload)?.reason).toBe(sha256(''));
  });

  it('covers the previous hash', () => {
    const payload = buildLedgerPayload(ledgerEvent(), 1);
    expect(ledgerEntryHash('a'.repeat(64), payload)).toBe(
      sha256(`${'a'.repeat(64)}\n${payload}`),
    );
  });

  it.each(['', 'nawba-ledger-v1', `other${'\n'.repeat(12)}`])(
    'rejects a foreign payload %#',
    (payload) => expect(parseLedgerPayload(payload)).toBeNull(),
  );

  it('names each changed field with both values', () => {
    const event = ledgerEvent();
    const moved = {
      ...event,
      occurredAt: new Date('2026-12-20T07:45:00.000Z'),
    };
    expect(
      diffLedgerPayloads(
        buildLedgerPayload(event, 1),
        buildLedgerPayload(moved, 1),
      ),
    ).toEqual([
      {
        field: 'occurredAt',
        recorded: '2026-12-20T07:02:03.045Z',
        current: '2026-12-20T07:45:00.000Z',
      },
    ]);
  });

  it('rejects an entry whose lookup columns contradict its payload', () => {
    const row = ledgerRow(ledgerEvent());
    expect(isLedgerRowIntact(row)).toBe(true);
    expect(isLedgerRowIntact({ ...row, seq: 2 })).toBe(false);
    expect(isLedgerRowIntact({ ...row, employeeId: row.eventId })).toBe(false);
  });
});
