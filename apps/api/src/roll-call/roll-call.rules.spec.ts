import type { PresenceShift } from '@nawba/shared';
import { markingOf, rollCallState, type PersonDay } from './roll-call.rules';

const DAY = {
  date: '2026-03-10',
  start: new Date('2026-03-09T23:00:00Z'),
  end: new Date('2026-03-10T23:00:00Z'),
};
const at = (time: string) => new Date(`2026-03-10T${time}:00Z`);

const shift = (more: Partial<PresenceShift> = {}): PresenceShift => ({
  date: DAY.date,
  start: at('08:00').toISOString(),
  end: at('16:00').toISOString(),
  graceMinutes: 5,
  checkInAt: null,
  checkOutAt: null,
  lateMinutes: 0,
  earlyLeaveMinutes: 0,
  status: 'absent',
  ...more,
});
const person = (more: Partial<PersonDay> = {}): PersonDay => ({
  onLeave: false,
  shifts: [],
  events: [],
  ...more,
});
const night = (more: Partial<PresenceShift> = {}) =>
  shift({
    date: '2026-03-09',
    start: '2026-03-09T21:00:00.000Z',
    end: '2026-03-10T05:00:00.000Z',
    ...more,
  });
const arrival = (time: string) => ({
  id: '1',
  type: 'check_in' as const,
  source: 'manual' as const,
  occurredAt: at(time).toISOString(),
});

describe('rollCallState', () => {
  const stateAt = (day: PersonDay, time: string) => rollCallState(day, DAY, at(time)).state;

  it('waits until the shift starts, then counts the person missing', () => {
    const absent = person({ shifts: [shift()] });
    expect(stateAt(absent, '07:59')).toBe('waiting');
    expect(stateAt(absent, '08:00')).toBe('missing');
  });

  it('keeps the arrival and the lateness the calculator gives', () => {
    const checkInAt = at('08:20').toISOString();
    const late = person({ shifts: [shift({ checkInAt, lateMinutes: 15, status: 'late' })] });
    expect(rollCallState(late, DAY, at('09:00'))).toEqual({ state: 'late', arrivedAt: checkInAt });
    const left = person({ shifts: [shift({ checkInAt, status: 'incomplete' })] });
    expect(stateAt(left, '09:00')).toBe('present');
  });

  it('follows leave, holidays and days without a shift', () => {
    expect(stateAt(person({ shifts: [shift({ status: 'on_leave' })] }), '09:00')).toBe('on_leave');
    expect(stateAt(person({ shifts: [shift({ status: 'off' })] }), '09:00')).toBe('off');
    expect(stateAt(person(), '09:00')).toBe('off');
    expect(stateAt(person({ onLeave: true }), '09:00')).toBe('on_leave');
  });

  it('shows the arrival of somebody who was not expected', () => {
    const came = person({ events: [arrival('09:00')] });
    expect(rollCallState(came, DAY, at('10:00'))).toEqual({
      state: 'off',
      arrivedAt: at('09:00').toISOString(),
    });
  });

  it('does not count last night for today', () => {
    const worked = night({ checkInAt: '2026-03-09T21:00:00.000Z', status: 'present' });
    expect(stateAt(person({ shifts: [worked, shift()] }), '09:00')).toBe('missing');
  });
});

describe('markingOf', () => {
  const kindAt = (day: PersonDay, time: string) => markingOf(day, DAY, at(time)).kind;

  it('is open from two hours before the shift to its end', () => {
    const absent = person({ shifts: [shift()] });
    expect(kindAt(absent, '05:59')).toBe('closed');
    expect(markingOf(absent, DAY, at('06:00'))).toEqual({ kind: 'open', since: at('06:00') });
    expect(kindAt(absent, '16:00')).toBe('open');
    expect(kindAt(absent, '16:01')).toBe('closed');
  });

  it('skips those already in, including on a night still running', () => {
    expect(kindAt(person({ shifts: [shift({ checkInAt: 'x' })] }), '09:00')).toBe('already');
    expect(kindAt(person({ shifts: [night({ checkInAt: 'x' })] }), '00:30')).toBe('already');
    expect(kindAt(person({ shifts: [night()] }), '00:30')).toBe('open');
  });

  it('accepts somebody without a shift once a day', () => {
    expect(markingOf(person(), DAY, at('09:00'))).toEqual({ kind: 'open', since: DAY.start });
    expect(kindAt(person({ events: [arrival('08:00')] }), '09:00')).toBe('already');
  });
});
