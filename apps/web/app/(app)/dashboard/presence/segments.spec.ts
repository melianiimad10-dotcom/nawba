import type { AttendanceEventType } from '@nawba/shared';
import { local, rowOf, shiftOf } from './presence.fixture';
import { buildMarks, buildSegments } from './segments';
import { clockLabel } from './time-axis';

const clock = (at: number) => clockLabel(at, 'Africa/Algiers');
function read(events: [AttendanceEventType, string][], now: string, shifts = [shiftOf()]) {
  const { segments, odd } = buildSegments(rowOf(events, shifts), local(now));
  return {
    bars: segments.map(({ kind, start, end }) => `${kind} ${clock(start)}-${clock(end)}`),
    odd: [...odd],
  };
}

describe('buildSegments', () => {
  it('cuts a full day at breaks and temporary exits', () => {
    const { bars, odd } = read(
      [
        ['check_in', '8'],
        ['break_start', '12'],
        ['break_end', '12:45'],
        ['temporary_exit', '15'],
        ['return', '15:20'],
        ['check_out', '17:05'],
      ],
      '23',
    );
    expect(bars).toEqual([
      'present 08:00-12:00',
      'break 12:00-12:45',
      'present 12:45-15:00',
      'exit 15:00-15:20',
      'present 15:20-17:05',
    ]);
    expect(odd).toEqual([]);
  });

  it('runs to now, then is an overrun after the planned end', () => {
    expect(read([['check_in', '8']], '10:30').bars).toEqual(['present 08:00-10:30']);
    expect(read([['check_in', '8']], '18').bars).toEqual([
      'present 08:00-17:00',
      'overrun 17:00-18:00',
    ]);
  });

  it('is uncertain from the last event once no check-out can come', () => {
    expect(read([['check_in', '8'], ['break_start', '12']], '23').bars).toEqual([
      'present 08:00-12:00',
      'unknown 12:00-17:00',
    ]);
    expect(read([['check_in', '18']], '23').bars).toEqual(['unknown 18:00-19:00']);
  });

  it('leaves out events later than now', () => {
    expect(read([['check_in', '8'], ['check_out', '17']], '9').bars).toEqual(['present 08:00-09:00']);
  });

  it('ignores a repeated check-in and closings without an opening', () => {
    const { bars, odd } = read(
      [
        ['break_end', '7:30'],
        ['check_in', '8'],
        ['check_in', '8:01'],
        ['return', '9'],
        ['check_out', '17'],
      ],
      '23',
    );
    expect(bars).toEqual(['present 08:00-17:00']);
    expect(odd).toEqual(['break_end@7:30', 'check_in@8:01', 'return@9']);
  });

  it('marks the time between two check-outs as contested', () => {
    const { bars, odd } = read([['check_in', '8'], ['check_out', '12'], ['check_out', '17']], '23');
    expect(bars).toEqual(['present 08:00-12:00', 'unknown 12:00-17:00']);
    expect(odd).toEqual(['check_out@17']);
  });

  it('shows the gap when someone leaves and comes back', () => {
    const events: [AttendanceEventType, string][] = [
      ['check_in', '8'], ['check_out', '12'], ['check_in', '13'], ['check_out', '17'],
    ];
    expect(read(events, '23').bars).toEqual(['present 08:00-12:00', 'present 13:00-17:00']);
  });

  it('ends a break with the check-out', () => {
    expect(read([['check_in', '8'], ['break_start', '16'], ['check_out', '17']], '23').bars).toEqual([
      'present 08:00-16:00',
      'break 16:00-17:00',
    ]);
  });

  it('follows two night shifts, the first one never closed', () => {
    const nights = [
      shiftOf({ date: '2026-12-21', start: new Date(local('-2')).toISOString(), end: new Date(local('6')).toISOString() }),
      shiftOf({ start: new Date(local('22')).toISOString(), end: new Date(local('30')).toISOString() }),
    ];
    const events: [AttendanceEventType, string][] = [['check_in', '-2'], ['check_in', '22'], ['check_out', '30']];
    expect(read(events, '40', nights).bars).toEqual(['unknown 22:00-06:00', 'present 22:00-06:00']);
  });

  it('accepts work without a planned shift', () => {
    expect(read([['check_in', '9']], '11', []).bars).toEqual(['present 09:00-11:00']);
    expect(read([['check_in', '9']], '40', []).bars).toEqual(['unknown 09:00-10:00']);
  });
});

describe('buildMarks', () => {
  const marks = (change: Parameters<typeof shiftOf>[0], now: string) =>
    buildMarks([shiftOf(change)], [], local(now)).map(
      ({ kind, start, end }) => `${kind} ${clock(start)}-${clock(end)}`,
    );

  it('spans exactly the minutes the API counts', () => {
    const worked = {
      status: 'late' as const,
      checkInAt: new Date(local('8:25')).toISOString(),
      checkOutAt: new Date(local('16:40')).toISOString(),
      lateMinutes: 15,
      earlyLeaveMinutes: 20,
    };
    expect(marks(worked, '23')).toEqual(['late 08:10-08:25', 'early 16:40-17:00']);
  });

  it('grows an absence only after the tolerated delay, never on leave', () => {
    expect(marks({}, '8:05')).toEqual([]);
    expect(marks({}, '9')).toEqual(['missing 08:10-09:00']);
    expect(marks({}, '23')).toEqual(['missing 08:10-17:00']);
    expect(marks({ status: 'on_leave' }, '23')).toEqual([]);
  });

  it('drops the early leave of someone who came back', () => {
    const shift = shiftOf({ checkInAt: new Date(local('8')).toISOString(), checkOutAt: new Date(local('12')).toISOString(), earlyLeaveMinutes: 300, status: 'present' });
    const back = [{ kind: 'present' as const, start: local('13'), end: local('14') }];
    expect(buildMarks([shift], back, local('14'))).toEqual([]);
  });
});
