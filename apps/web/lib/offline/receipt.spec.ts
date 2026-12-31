import { matchesReceipt, parseIsoInstant } from './receipt';

const employeeId = 'emp-test-a';
const sent = { type: 'check_in', occurredAt: '2026-03-02T07:00:00.000Z' };
const event = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt-test-1',
  employeeId,
  type: sent.type,
  occurredAt: sent.occurredAt,
  ...overrides,
});
const payload = (overrides: Record<string, unknown> = {}) => ({ event: event(overrides) });

describe('matchesReceipt accepts a complete matching receipt', () => {
  it('with the same Z timestamp', () => {
    expect(matchesReceipt(payload(), employeeId, sent)).toBe(true);
  });

  it.each([
    '2026-03-02T07:00:00Z',
    '2026-03-02T07:00Z',
    '2026-03-02T08:00:00.000+01:00',
    '2026-03-02T02:30:00-04:30',
    '2026-03-02T07:00:00.000000Z',
    '2026-03-01T23:00:00.000-08:00',
  ])('with the same instant written as %s', (occurredAt) => {
    expect(matchesReceipt(payload({ occurredAt }), employeeId, sent)).toBe(true);
  });

  it('when the sent time uses an offset and the receipt uses Z', () => {
    const offsetSent = { type: 'check_out', occurredAt: '2026-03-02T18:15:30.250+02:00' };
    const body = payload({ type: 'check_out', occurredAt: '2026-03-02T16:15:30.25Z' });
    expect(matchesReceipt(body, employeeId, offsetSent)).toBe(true);
  });

  it('ignores extra fields on the payload and the event', () => {
    const body = { ok: true, event: { ...event(), deviceId: 'device-test' } };
    expect(matchesReceipt(body, employeeId, sent)).toBe(true);
  });
});

describe('matchesReceipt refuses an incomplete or mismatched receipt', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'created'],
    ['a number', 201],
    ['an array', [event()]],
    ['an empty object', {}],
    ['a null event', { event: null }],
    ['a string event', { event: 'evt-test-1' }],
    ['an array event', { event: [event()] }],
  ])('payload is %s', (_label, body) => {
    expect(matchesReceipt(body, employeeId, sent)).toBe(false);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   \t'],
    ['a number', 42],
    ['an object', { value: 'evt-test-1' }],
  ])('event id is %s', (_label, id) => {
    expect(matchesReceipt(payload({ id }), employeeId, sent)).toBe(false);
  });

  it.each([
    ['another employee', 'emp-test-b'],
    ['a different case', 'EMP-TEST-A'],
    ['padded', ` ${employeeId} `],
    ['missing', undefined],
  ])('event employee is %s', (_label, value) => {
    expect(matchesReceipt(payload({ employeeId: value }), employeeId, sent)).toBe(false);
  });

  it('refuses a blank expected employee even when the event matches it', () => {
    expect(matchesReceipt(payload({ employeeId: '' }), '', sent)).toBe(false);
  });

  it.each([
    ['another action', 'check_out'],
    ['a different case', 'CHECK_IN'],
    ['missing', undefined],
  ])('event type is %s', (_label, type) => {
    expect(matchesReceipt(payload({ type }), employeeId, sent)).toBe(false);
  });

  it.each([
    ['another instant', '2026-03-02T07:00:01.000Z'],
    ['one millisecond later', '2026-03-02T07:00:00.001Z'],
    ['one microsecond later', '2026-03-02T07:00:00.000001Z'],
    ['the same wall time in another zone', '2026-03-02T07:00:00.000+01:00'],
    ['a local time without zone', '2026-03-02T07:00:00.000'],
    ['a date only', '2026-03-02'],
    ['a space separator', '2026-03-02 07:00:00.000Z'],
    ['a lowercase zone', '2026-03-02T07:00:00.000z'],
    ['an unknown offset -00:00', '2026-03-02T07:00:00.000-00:00'],
    ['a compact offset', '2026-03-02T08:00:00.000+0100'],
    ['an impossible day', '2026-02-30T07:00:00.000Z'],
    ['an impossible month', '2026-13-02T07:00:00.000Z'],
    ['hour 24', '2026-03-02T24:00:00.000Z'],
    ['a leap second', '2026-03-02T06:59:60.000Z'],
    ['an out-of-range offset', '2026-03-02T07:00:00.000+24:00'],
    ['a human date', 'Mon, 02 Mar 2026 07:00:00 GMT'],
    ['an epoch number', Date.UTC(2026, 2, 2, 7)],
    ['missing', undefined],
  ])('event time is %s', (_label, occurredAt) => {
    expect(matchesReceipt(payload({ occurredAt }), employeeId, sent)).toBe(false);
  });

  it.each([
    ['without zone', '2026-03-02T07:00:00.000'],
    ['invalid', 'not-a-date'],
    ['impossible', '2026-02-30T07:00:00.000Z'],
  ])('sent time is %s', (_label, occurredAt) => {
    const body = payload({ occurredAt: '2026-03-02T07:00:00.000Z' });
    expect(matchesReceipt(body, employeeId, { ...sent, occurredAt })).toBe(false);
  });
});

describe('parseIsoInstant', () => {
  it('accepts 29 February only in leap years', () => {
    expect(parseIsoInstant('2028-02-29T00:00:00Z')).not.toBeNull();
    expect(parseIsoInstant('2026-02-29T00:00:00Z')).toBeNull();
    expect(parseIsoInstant('2000-02-29T00:00:00Z')).not.toBeNull();
    expect(parseIsoInstant('2100-02-29T00:00:00Z')).toBeNull();
  });

  it('matches Date.UTC for a regular instant', () => {
    expect(parseIsoInstant('2026-03-02T07:00:00.123Z')).toEqual({
      seconds: Date.UTC(2026, 2, 2, 7) / 1000,
      nanos: 123_000_000,
    });
  });
});
