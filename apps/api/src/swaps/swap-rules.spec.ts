import {
  addRotaDays,
  assignmentOn,
  createSwapSchema,
  sameSwapDays,
  swapDays,
  swapPeriodSchema,
  swapProblems,
  swapRows,
  type SwapAssignment,
  type SwapPair,
  type SwapPerson,
  type SwapShift,
} from '@nawba/shared';

const BRANCH = 'branch';
const WEEKDAYS = [7, 1, 2, 3, 4];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const shift = (id: string, start: number, end: number, workingDays = WEEKDAYS): SwapShift => ({
  id,
  name: id,
  branchId: BRANCH,
  startMinute: start * 60,
  endMinute: end * 60,
  workingDays,
});
const morning = shift('morning', 8, 16);
const evening = shift('evening', 14, 22);
const night = shift('night', 22, 6);

let next = 0;
const row = (item: SwapShift, from = '2026-01-01', to: string | null = null): SwapAssignment => ({
  id: `row-${(next += 1)}`,
  from,
  to,
  shift: item,
});
const person = (assignments: SwapAssignment[], leaves: { from: string; to: string }[] = []): SwapPerson => ({
  assignments,
  leaves,
});
const pair = (requester: SwapPerson, colleague: SwapPerson): SwapPair => ({
  requester,
  colleague,
});
const period = (from: string, to = from) => ({ from, to });
/** 2027-01-03 is a Sunday, the first working day of the week. */
const check = (people: SwapPair, from: string, to = from) =>
  swapProblems(people, period(from, to), BRANCH).map(({ kind, side, date }) => `${kind} ${side} ${date}`);

describe('swapProblems', () => {
  it('allows a whole week between morning and evening', () => {
    const people = pair(person([row(morning)]), person([row(evening)]));
    expect(check(people, '2027-01-03', '2027-01-07')).toEqual([]);
  });

  it('looks at the rest before and after the period', () => {
    const people = pair(person([row(morning)]), person([row(night)]));
    // The requester ends a night on Tuesday at 6:00 and starts again at 8:00.
    // The colleague ends one on Monday at 6:00 and starts at 8:00.
    expect(check(people, '2027-01-04')).toEqual(['rest requester 2027-01-05', 'rest colleague 2027-01-04']);
    // Weekends before and after leave enough rest.
    expect(check(people, '2027-01-03', '2027-01-07')).toEqual([]);
  });

  it('accepts exactly eleven hours and refuses one minute less', () => {
    const early = { ...shift('early', 5, 13), startMinute: 5 * 60 };
    const ends = { ...shift('ends', 10, 18) };
    const people = (endMinute: number) => pair(person([row({ ...ends, endMinute })]), person([row(early)]));
    expect(check(people(18 * 60), '2027-01-03')).toEqual([]);
    expect(check(people(18 * 60 + 1), '2027-01-03')).toEqual(['rest colleague 2027-01-04']);
  });

  it('counts at most six days in a row across the edges of the period', () => {
    const six = shift('six', 8, 16, [6, 7, 1, 2, 3, 4]);
    const friday = shift('friday', 8, 16, [5]);
    // Saturday to Thursday, then the colleague's Friday: seven days.
    const people = pair(person([row(six)]), person([row(friday)]));
    expect(check(people, '2027-01-08')).toEqual(['days requester 2027-01-08']);
    const five = pair(person([row(morning)]), person([row(friday)]));
    expect(check(five, '2027-01-08')).toEqual([]);
  });

  it('reports a run that is completed only after the period', () => {
    const sunday = person([
      row(shift('sat', 8, 16, [6]), '2027-01-02', '2027-01-02'),
      row(shift('off', 8, 16, [5]), '2027-01-03', '2027-01-03'),
      row(shift('all', 8, 16, EVERY_DAY), '2027-01-04'),
    ]);
    const people = pair(sunday, person([row(morning)]));
    expect(check(people, '2027-01-03')).toContain('days requester 2027-01-08');
  });

  it('forbids work on leave, but not a day off on leave', () => {
    const away = [period('2027-01-04')];
    const people = (requester: SwapShift, colleague: SwapShift) =>
      pair(person([row(requester)], away), person([row(colleague)]));
    const midday = shift('midday', 12, 20);
    expect(check(people(morning, midday), '2027-01-04')).toEqual(['leave requester 2027-01-04']);
    const fridays = shift('fridays', 8, 16, [5]);
    expect(check(people(morning, fridays), '2027-01-04')).toEqual([]);
  });

  it('refuses a day without shift, an unclear one, and nothing to exchange', () => {
    const until = person([row(morning, '2026-01-01', '2027-01-04')]);
    const other = person([row(evening)]);
    expect(check(pair(until, other), '2027-01-04', '2027-01-05')).toEqual(['no_shift requester 2027-01-05']);
    const twice = person([row(morning, '2027-01-01'), row(night, '2027-01-01')]);
    expect(check(pair(twice, other), '2027-01-04')).toEqual(['unclear requester 2027-01-04']);
    const elsewhere = person([row({ ...morning, branchId: 'else' })]);
    expect(check(pair(other, elsewhere), '2027-01-04')).toEqual(['unclear colleague 2027-01-04']);
    expect(check(pair(other, person([row(evening)])), '2027-01-04')).toEqual(['same null null']);
    // A Friday: neither of the two shifts is worked.
    expect(check(pair(other, person([row(morning)])), '2027-01-08')).toEqual(['same null null']);
  });
});

describe('sameSwapDays', () => {
  it('sees new hours and ignores a new name', () => {
    const days = (item: SwapShift) =>
      swapDays(pair(person([row(item)]), person([row(evening)])), period('2027-01-04'));
    expect(sameSwapDays(days(morning), days({ ...morning, name: 'Renamed' }))).toBe(true);
    expect(sameSwapDays(days(morning), days({ ...morning, endMinute: 900 }))).toBe(false);
    expect(sameSwapDays(days(morning), [])).toBe(false);
  });
});

describe('swapRows', () => {
  /** Applies the rows as the database would. */
  function apply(people: SwapPair, side: 'requester' | 'colleague', from: string, to: string) {
    const { removed, added } = swapRows(people, side, period(from, to));
    const shifts = new Map(
      [...people.requester.assignments, ...people.colleague.assignments].map((item) => [
        item.shift.id,
        item.shift,
      ]),
    );
    return [
      ...people[side].assignments.filter((item) => !removed.includes(item)),
      ...added.map((item) => row(shifts.get(item.shiftId) ?? morning, item.from, item.to)),
    ];
  }

  it('writes one row per stretch of the same shift', () => {
    const colleague = person([row(evening), row(night, '2027-01-05')]);
    const people = pair(person([row(morning)]), colleague);
    expect(swapRows(people, 'requester', period('2027-01-03', '2027-01-07'))).toEqual({
      removed: [],
      added: [
        { shiftId: 'evening', branchId: BRANCH, from: '2027-01-03', to: '2027-01-04' },
        { shiftId: 'night', branchId: BRANCH, from: '2027-01-05', to: '2027-01-07' },
      ],
    });
  });

  it('moves a row that starts inside the period to the day after', () => {
    const planned = row(night, '2027-01-05');
    const people = pair(person([row(morning), planned]), person([row(evening)]));
    const rows = swapRows(people, 'requester', period('2027-01-03', '2027-01-06'));
    expect(rows.removed).toEqual([planned]);
    expect(rows.added).toEqual([
      { shiftId: 'evening', branchId: BRANCH, from: '2027-01-03', to: '2027-01-06' },
      { shiftId: 'night', branchId: BRANCH, from: '2027-01-07', to: null },
    ]);
  });

  it('gives the exchanged shift inside and changes nothing outside, on random rotas', () => {
    let seed = 11;
    const random = (limit: number) => (seed = (seed * 16807) % 2147483647) % limit;
    const start = '2027-01-01';
    const shifts = [morning, evening, night];
    const somebody = () => {
      const starts = new Set<number>();
      while (starts.size < 5) starts.add(random(24));
      return person([
        row(shifts[random(3)]),
        ...[...starts].map((offset) => {
          const from = addRotaDays(start, offset);
          const to = random(4) === 0 ? null : addRotaDays(from, random(12));
          return row(shifts[random(3)], from, to);
        }),
      ]);
    };
    function checkExchange(people: ReturnType<typeof pair>, from: string, to: string) {
      for (const side of ['requester', 'colleague'] as const) {
        const after = apply(people, side, from, to);
        const keys = after.map((item) => `${item.shift.id} ${item.from}`);
        expect(new Set(keys).size).toBe(keys.length);
        for (let offset = -3; offset < 45; offset += 1) {
          const date = addRotaDays(start, offset);
          const inside = date >= from && date <= to;
          const source = inside === (side === 'requester') ? 'colleague' : 'requester';
          const { assignment, unclear } = assignmentOn(after, date);
          expect(unclear).toBe(false);
          expect(assignment?.shift.id).toBe(
            assignmentOn(people[source].assignments, date).assignment?.shift.id,
          );
        }
      }
    }
    for (let round = 0; round < 400; round += 1) {
      const people = pair(somebody(), somebody());
      const from = addRotaDays(start, random(20));
      const to = addRotaDays(from, random(7));
      checkExchange(people, from, to);
    }
  });
});

describe('swap schemas', () => {
  it.each([
    ['2027-01-04', '2027-01-04', true],
    ['2027-01-04', '2027-01-10', true],
    ['2027-01-04', '2027-01-11', false],
    ['2027-01-04', '2027-01-03', false],
    ['2027-02-31', '2027-02-31', false],
    ['2027-13-01', '2027-13-01', false],
  ])('from %s to %s: %s', (from, to, valid) => {
    expect(swapPeriodSchema.safeParse({ from, to }).success).toBe(valid);
  });

  it('needs a reason that is not only spaces', () => {
    const body = {
      ...period('2027-01-04'),
      colleagueId: '11111111-1111-4111-8111-111111111111',
    };
    expect(createSwapSchema.safeParse({ ...body, reason: '     ' }).success).toBe(false);
    expect(createSwapSchema.safeParse({ ...body, reason: 'Exam' }).success).toBe(true);
  });
});
