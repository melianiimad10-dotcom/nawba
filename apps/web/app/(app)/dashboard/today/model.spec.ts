import type {
  AttendanceDashboard,
  AttendanceEventType,
  AttendanceRow,
  PresenceRow,
  PresenceTimeline,
  RollCallDto,
  RollCallState,
} from '@nawba/shared';
import { sumApprovals, todayFacts } from './model';

const DAY = '2026-03-02';
const at = (time: string) => `${DAY}T${time}:00.000Z`;

const row = (id: string, values: Partial<AttendanceRow> = {}): AttendanceRow => ({
  employeeId: id,
  employeeName: `Person ${id}`,
  employeeNumber: id,
  branchId: 'b',
  branchName: 'B',
  checkInAt: null,
  checkOutAt: null,
  breakMinutes: 0,
  workedMinutes: 0,
  lateMinutes: 0,
  earlyLeaveMinutes: 0,
  status: 'absent',
  ...values,
});
const dashboard = (rows: AttendanceRow[]) =>
  ({ date: DAY, totalEmployees: rows.length, rows }) as AttendanceDashboard;
const moves = (id: string, start: string, types: AttendanceEventType[] = []) =>
  ({
    employeeId: id,
    shifts: [{ date: DAY, start: at(start) }],
    events: types.map((type) => ({ type, occurredAt: at(start) })),
  }) as PresenceRow;
const presence = (rows: PresenceRow[], readAt = '09:00') =>
  ({ date: DAY, readAt: at(readAt), rows }) as PresenceTimeline;
const rollCall = (states: RollCallState[], cameUnexpected = false) =>
  ({
    people: states.map((state, index) => ({
      id: String(index),
      name: `N${index}`,
      state,
      arrivedAt: state === 'present' || state === 'late' || cameUnexpected ? at('08:00') : null,
    })),
  }) as unknown as RollCallDto;

describe('todayFacts', () => {
  it('waits for a shift that has not started, even without the timeline', () => {
    const facts = todayFacts(dashboard([row('later', { status: 'scheduled' }), row('gone')]), null, null, true);
    expect(facts).toMatchObject({ waiting: 1, expected: 2 });
    expect(facts.missing.map(({ id }) => id)).toEqual(['gone']);
  });

  it.each([0, 1, 2, 11, 100])('counts %i people from the roll call', (count) => {
    const facts = todayFacts(
      dashboard([]),
      null,
      rollCall([...Array<RollCallState>(count).fill('present'), 'missing', 'waiting']),
      true,
    );
    expect(facts).toMatchObject({ here: count, out: 0, waiting: 1, expected: count + 2 });
    expect(facts.missing).toHaveLength(1);
  });

  it('counts someone who came without being expected', () => {
    const facts = todayFacts(dashboard([]), null, rollCall(['off', 'on_leave'], true), true);
    expect(facts).toMatchObject({ here: 2, expected: 0, missing: [] });
  });

  it('does not count as here someone who left or stepped out', () => {
    const answer = rollCall(['present', 'late', 'present']);
    const timeline = presence([
      moves('0', '08:00', ['check_in', 'check_out']),
      moves('1', '08:00', ['check_in', 'temporary_exit']),
      moves('2', '08:00', ['check_in', 'break_start']),
    ]);
    expect(todayFacts(dashboard([]), timeline, answer, true)).toMatchObject({ here: 1, out: 2 });
    expect(todayFacts(dashboard([]), timeline, answer, false)).toMatchObject({ here: 3, out: 0 });
  });

  it('works from the dashboard when the roll call does not answer', () => {
    const facts = todayFacts(
      dashboard([
        row('in', { checkInAt: at('08:00'), status: 'missing_checkout' }),
        row('late', { checkInAt: at('08:30'), lateMinutes: 20, status: 'missing_checkout' }),
        row('gone', { checkInAt: at('08:00'), checkOutAt: at('08:50'), status: 'present' }),
        row('missing'),
        row('later'),
        row('leave', { status: 'on_leave' }),
        row('off', { status: 'off' }),
        row('extra', { status: 'off' }),
      ]),
      presence([
        moves('missing', '08:00'),
        moves('later', '14:00'),
        moves('extra', '08:00', ['check_in']),
      ]),
      null,
      true,
    );
    expect(facts).toMatchObject({ here: 3, out: 1, waiting: 1, expected: 5 });
    expect(facts.missing.map(({ id }) => id)).toEqual(['missing']);
    expect(facts.late).toMatchObject([{ id: 'late', arrivedAt: at('08:30') }]);
  });

  it('still answers without the timeline', () => {
    expect(todayFacts(dashboard([row('a')]), null, null, true).missing).toHaveLength(1);
    expect(todayFacts(dashboard([]), null, null, true)).toMatchObject({ here: 0, expected: 0 });
  });
});

describe('sumApprovals', () => {
  it('never reads a failure as zero', () => {
    expect(sumApprovals({ corrections: 1, leave: 2, overtime: 0 })).toEqual({ total: 3, partial: false });
    expect(sumApprovals({ corrections: null, leave: 0, overtime: 0 })).toEqual({ total: 0, partial: true });
  });
});
