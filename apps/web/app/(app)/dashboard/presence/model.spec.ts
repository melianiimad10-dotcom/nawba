import type { PresenceRow } from '@nawba/shared';
import { countAt, countOpen, stepsWithin } from './coverage';
import { arrange, buildCoverage, buildLanes, summarize, timelineBounds, workingHours } from './model';
import { iso, local, rowOf, shiftOf } from './presence.fixture';
import { HOUR } from './time-axis';

const late = shiftOf({ checkInAt: iso('8:25'), lateMinutes: 15, status: 'missing_checkout' });
const onTime = shiftOf({ checkInAt: iso('8'), status: 'missing_checkout' });
const team: PresenceRow[] = [
  rowOf([['check_in', '8']], [onTime], { employeeId: 'a', employeeName: 'Bilal' }),
  rowOf([['check_in', '8:25'], ['break_start', '10']], [late], { employeeId: 'b', employeeName: 'Amel' }),
  rowOf([], [shiftOf()], { employeeId: 'c', employeeName: 'Chafik' }),
  rowOf([], [shiftOf({ status: 'on_leave' })], { employeeId: 'd', employeeName: 'Dina', onLeave: true }),
  rowOf([], [], { employeeId: 'e', employeeName: 'Emna' }),
];
const at = (time: string) => {
  const now = local(time);
  const lanes = buildLanes(team, now);
  return { now, lanes, coverage: buildCoverage(lanes) };
};
const keys = (time: string) => at(time).lanes.map(({ state }) => state.key);

describe('coverage', () => {
  it('counts open intervals, ends excluded', () => {
    const steps = countOpen([{ start: 1, end: 5 }, { start: 3, end: 8 }, { start: 5, end: 6 }, { start: 4, end: 4 }]);
    expect([0, 1, 3, 5, 6, 8].map((time) => countAt(steps, time))).toEqual([0, 1, 2, 2, 1, 0]);
    expect(steps.at(-1)).toEqual({ at: 8, count: 0 });
  });

  it('starts a cut view with the count already in force', () => {
    const steps = countOpen([{ start: 1, end: 9 }]);
    expect(stepsWithin(steps, { start: 4, end: 6 })).toEqual([{ at: 4, count: 1 }]);
  });

  it('compares people on site with people planned, without leave', () => {
    const { coverage } = at('10:30');
    expect([8, 9, 10].map((hour) => countAt(coverage.onSite, local(`${hour}:05`)))).toEqual([1, 2, 1]);
    expect(countAt(coverage.planned, local('9'))).toBe(3);
    expect(coverage.peak).toBe(3);
  });
});

describe('states and figures', () => {
  it('follows the morning', () => {
    expect(keys('7')).toEqual(['before', 'before', 'before', 'leave', 'off']);
    expect(keys('8:05')).toEqual(['present', 'due', 'due', 'leave', 'off']);
    expect(keys('10:30')).toEqual(['present', 'break', 'missing', 'leave', 'off']);
    expect(keys('17:30')).toEqual(['overrun', 'break', 'absent', 'leave', 'off']);
    expect(keys('23')).toEqual(['unknown', 'unknown', 'absent', 'leave', 'off']);
  });

  it('expects nobody on a public holiday, except those who came', () => {
    const off = rowOf([], [shiftOf({ status: 'off' })]);
    for (const time of ['7', '8:05', '10:30', '17:30']) {
      const now = local(time);
      const lanes = buildLanes([off], now);
      expect(lanes[0].state).toEqual({ key: 'off', at: null });
      expect(summarize(lanes, buildCoverage(lanes), '2026-12-22', now)).toMatchObject({
        expected: 0,
        absent: 0,
      });
    }
    const came = rowOf([['check_in', '8']], [onTime]);
    expect(buildLanes([came], local('9'))[0].state.key).toBe('present');
  });

  it('counts presence from the arrival, across a finished break', () => {
    const back = rowOf([['check_in', '8'], ['break_start', '12'], ['break_end', '13']], [onTime]);
    expect(buildLanes([back], local('14'))[0].state).toEqual({ key: 'present', at: local('8') });
  });

  it('summarizes the present instant', () => {
    const { lanes, coverage, now } = at('10:30');
    expect(summarize(lanes, coverage, '2026-12-22', now)).toMatchObject({
      onSite: 1, expected: 3, paused: 1, late: 1, lateMinutes: 15, absent: 1,
    });
    const early = at('8:05');
    expect(summarize(early.lanes, early.coverage, '2026-12-22', early.now).absent).toBe(0);
  });

  it('filters and sorts without losing anybody', () => {
    const { lanes } = at('10:30');
    const names = (group: '' | 'missing', sort: 'name' | 'arrival' | 'state') =>
      arrange(lanes, { group, sort }, 'fr').map(({ row }) => row.employeeName[0]).join('');
    expect(names('', 'name')).toBe('ABCDE');
    expect(names('', 'arrival')).toBe('BACDE');
    expect(names('', 'state')).toBe('CBADE');
    expect(names('missing', 'name')).toBe('C');
  });
});

describe('spans', () => {
  const view = (rows: PresenceRow[]) => ({
    date: '2026-12-22', timezone: 'Africa/Algiers', dayStart: iso('0'), dayEnd: iso('24'),
    readAt: iso('10'), truncated: false, rows,
  });
  const night = shiftOf({ start: iso('22'), end: iso('30') });

  it('extends the day only for a shift that crosses midnight', () => {
    expect(timelineBounds(view(team))).toEqual({ start: local('0'), end: local('24') });
    expect(timelineBounds(view([rowOf([], [night])])).end).toBe(local('30') + HOUR);
  });

  it('frames the planned hours, or a usual day without any', () => {
    expect(workingHours(view(team))).toEqual({ start: local('7'), end: local('18') });
    expect(workingHours(view([rowOf([], [night])]))).toEqual({ start: local('7'), end: local('19') });
  });
});
