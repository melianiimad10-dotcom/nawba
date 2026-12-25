import {
  addRotaDays,
  assignLowestCost,
  balanceNewcomers,
  canFollow,
  countBurden,
  datePoints,
  isNight,
  isWorkable,
  planRota,
  pointsFrom,
  weekPoints,
  type RotaEmployee,
  type RotaInput,
  type RotaShift,
} from '@nawba/shared';

import { workedSpans } from './fairness.history';

const shift = (id: string, start: number, end: number, workingDays: number[]): RotaShift => ({
  id,
  startMinute: start * 60,
  endMinute: end * 60,
  workingDays,
});
const WEEKDAYS = [7, 1, 2, 3, 4];
const morning = shift('morning', 8, 16, WEEKDAYS);
const night = shift('night', 22, 6, WEEKDAYS);
const weekend = shift('weekend', 8, 16, [5, 6]);
const person = (id: string, more: Partial<RotaEmployee> = {}): RotaEmployee => ({
  id,
  points: 0,
  usualShiftId: null,
  previousShiftId: null,
  leaves: [],
  ...more,
});
/** 2027-01-03 is a Sunday. */
const plan = (more: Partial<RotaInput>) =>
  planRota({
    from: '2027-01-03',
    weeks: 1,
    shifts: [morning, night, weekend],
    needs: [{ shiftId: 'night', staff: 1 }],
    employees: [person('a'), person('b')],
    ...more,
  });
const permutations = (items: number[]): number[][] =>
  items.length === 0
    ? [[]]
    : items.flatMap((item) =>
        permutations(items.filter((other) => other !== item)).map((rest) => [item, ...rest]),
      );

describe('rota rules', () => {
  it.each([
    [22, 30, true],
    [21, 24, true],
    [14, 22, false],
    [0, 8, true],
    [3, 11, false],
    [8, 17, false],
  ])('%d h to %d h is a night: %s', (start, end, expected) => {
    expect(isNight(start * 60, end * 60)).toBe(expected);
  });

  it('counts five nights, or two weekend days', () => {
    expect([morning, night, weekend].map(weekPoints)).toEqual([0, 5, 2]);
  });

  it('counts a public holiday once, also on a weekend day', () => {
    // Monday 4 and Friday 8 January 2027.
    const holidays = new Set(['2027-01-04', '2027-01-08']);
    const points = [morning, night, weekend].map((item) => pointsFrom(item, '2027-01-03', holidays));
    expect(points).toEqual([1, 6, 2]);
    expect(datePoints(morning, '2027-01-08', holidays)).toBe(0);
    expect(pointsFrom(night, '2027-01-03')).toBe(weekPoints(night));
  });

  it('refuses a shift without daily or weekly rest', () => {
    expect(isWorkable(shift('x', 6, 20, WEEKDAYS))).toBe(false);
    expect(isWorkable(shift('x', 8, 16, [1, 2, 3, 4, 5, 6, 7]))).toBe(false);
  });

  it('needs eleven hours and at most six days in a row between two weeks', () => {
    const all = shift('six', 22, 6, [1, 2, 3, 4, 5, 6]);
    // From Monday: work ends on Sunday at 6:00, the next shift starts Monday.
    expect(canFollow(all, shift('early', 8, 16, [1]), 1)).toBe(true);
    const late = shift('late', 22, 6, [2, 3, 4, 5, 6, 7]);
    expect(canFollow(late, shift('early', 8, 16, [1]), 1)).toBe(false);
    expect(canFollow(shift('d', 8, 16, [4, 5, 6, 7]), shift('e', 8, 16, [1, 2]), 1)).toBe(true);
    expect(canFollow(shift('d', 8, 16, [4, 5, 6, 7]), shift('e', 8, 16, [1, 2, 3]), 1)).toBe(false);
  });
});

describe('assignLowestCost', () => {
  it('finds the best sharing, compared with every possibility', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) % 100;
    for (let round = 0; round < 60; round += 1) {
      const cost = Array.from({ length: 4 }, () => Array.from({ length: 6 }, () => random() - 40));
      const price = (columns: number[]) =>
        cost.reduce((sum, row, index) => sum + row[columns[index]], 0);
      const found = assignLowestCost(cost);
      expect(new Set(found).size).toBe(4);
      const best = Math.min(...permutations([0, 1, 2, 3, 4, 5]).map(price));
      expect(price(found)).toBe(best);
    }
  });
});

describe('planRota', () => {
  it('gives the nights to those who had the fewest', () => {
    const { weeks } = plan({ employees: [person('a', { points: 10 }), person('b', { points: 2 })] });
    expect(weeks[0].assignments).toEqual([{ shiftId: 'night', employeeId: 'b', points: 5 }]);
  });

  it('brings unequal totals together over the weeks', () => {
    const { totals } = plan({
      weeks: 8,
      needs: [
        { shiftId: 'night', staff: 1 },
        { shiftId: 'weekend', staff: 1 },
      ],
      employees: [person('a', { points: 12 }), person('b'), person('c', { points: 5 }), person('d', { points: 1 })],
    });
    const after = totals.map((row) => row.after);
    expect(after.reduce((sum, value) => sum + value, 0)).toBe(18 + 8 * 7);
    expect(Math.max(...after) - Math.min(...after)).toBeLessThanOrEqual(5);
  });

  it('leaves people on leave alone and reports the empty place', () => {
    const away = [{ from: '2027-01-05', to: '2027-01-05' }];
    const { weeks } = plan({
      employees: [person('a', { leaves: away }), person('b', { points: 50 })],
    });
    expect(weeks[0].assignments[0].employeeId).toBe('b');
    const empty = plan({ employees: [person('a', { leaves: away })] });
    expect(empty.weeks[0]).toMatchObject({ assignments: [], missing: [{ shiftId: 'night', staff: 1 }] });
  });

  it('never gives two shifts to one person in a week', () => {
    const { weeks } = plan({
      weeks: 4,
      needs: [
        { shiftId: 'night', staff: 2 },
        { shiftId: 'weekend', staff: 2 },
      ],
      employees: ['a', 'b', 'c'].map((id) => person(id)),
    });
    for (const week of weeks) {
      expect(new Set(week.assignments.map(({ employeeId }) => employeeId)).size).toBe(3);
      expect(week.missing.reduce((sum, { staff }) => sum + staff, 0)).toBe(1);
    }
  });

  it('counts the usual shift of those who are not chosen', () => {
    const { totals } = plan({
      employees: [person('a', { usualShiftId: 'weekend', previousShiftId: 'weekend' }), person('b')],
    });
    expect(totals.reduce((sum, { after }) => sum + after, 0)).toBeGreaterThanOrEqual(5);
  });

  it('counts the public holidays of the weeks it proposes', () => {
    const { weeks } = plan({ weeks: 2, holidays: new Set(['2027-01-04']) });
    expect(weeks.map(({ assignments }) => assignments[0].points)).toEqual([6, 5]);
  });

  it('gives the same plan whatever the order of the people', () => {
    const people = ['a', 'b', 'c', 'd'].map((id, index) => person(id, { points: index % 2 }));
    expect(plan({ weeks: 6, employees: people })).toEqual(
      plan({ weeks: 6, employees: [...people].reverse() }),
    );
  });
});

describe('history', () => {
  const at = (value: string) => new Date(`${value}:00Z`);
  it('pairs punches in local time and ignores a missing departure', () => {
    const spans = workedSpans(
      [
        { type: 'check_in', occurredAt: at('2026-12-18T21:00') },
        { type: 'check_out', occurredAt: at('2026-12-19T05:00') },
        { type: 'check_in', occurredAt: at('2026-12-20T07:00') },
        { type: 'check_in', occurredAt: at('2026-12-21T07:00') },
        { type: 'check_out', occurredAt: at('2026-12-21T15:00') },
      ],
      'Africa/Algiers',
    );
    expect(spans.map(({ date }) => date)).toEqual(['2026-12-18', '2026-12-21']);
    // Friday night: one night and one weekend day.
    expect(countBurden(spans)).toEqual({ nights: 1, weekendDays: 1, points: 2 });
    // The Friday is a public holiday too: nothing more. The Monday is: one point.
    expect(countBurden(spans, new Set(['2026-12-18', '2026-12-21']))).toEqual({
      nights: 1,
      weekendDays: 2,
      points: 3,
    });
  });

  it('starts a newcomer at the team average', () => {
    const [old, recent] = balanceNewcomers(
      [
        { points: 12, daysPresent: 84 },
        { points: 0, daysPresent: 0 },
      ],
      84,
    );
    expect([old, recent]).toEqual([12, 12]);
  });

  it('adds days across a year', () => {
    expect(addRotaDays('2026-12-30', 5)).toBe('2027-01-04');
  });
});
