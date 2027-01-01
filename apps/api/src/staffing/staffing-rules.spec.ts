import {
  addRotaDays,
  rotaWeekday,
  simulateStaffing,
  staffingRequestSchema,
  type StaffingInput,
  type StaffingPerson,
  type StaffingPlan,
  type StaffingShift,
} from '@nawba/shared';

const BRANCH = 'branch';
const SUNDAY = '2027-01-03';
const WEEK = [7, 1, 2, 3, 4];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const shift = (id: string, start: number, end: number, workingDays = WEEK): StaffingShift => ({
  id,
  name: id,
  branchId: BRANCH,
  startMinute: start * 60,
  endMinute: end * 60,
  workingDays,
  from: '2026-01-01',
  to: null,
});
const morning = shift('morning', 8, 16);
const evening = shift('evening', 14, 22);
const night = shift('night', 22, 6);

type Row = { shift: StaffingShift; from?: string; to?: string | null };
const person = (id: string, rows: Row[], more: Partial<StaffingPerson> = {}): StaffingPerson => ({
  id,
  points: 0,
  startDate: '2025-01-01',
  leaves: [],
  assignments: rows.map((row, index) => ({
    id: `${id}-${index}`,
    from: row.from ?? '2026-01-01',
    to: row.to ?? null,
    shift: row.shift,
  })),
  ...more,
});
const run = (more: Partial<StaffingInput>): StaffingPlan =>
  simulateStaffing({
    from: SUNDAY,
    days: 1,
    shifts: [morning, evening, night],
    people: [],
    absentIds: [],
    minimums: [],
    holidays: [],
    staffHolidays: false,
    ...more,
  });
const cell = (plan: StaffingPlan, shiftId: string, date = SUNDAY) =>
  plan.cells.find((item) => item.shiftId === shiftId && item.date === date);

describe('staffing grid', () => {
  it('counts leave and absence once and needs the planned number by default', () => {
    const leave = { leaves: [{ from: SUNDAY, to: SUNDAY }] };
    const plan = run({
      people: [
        person('a', [{ shift: morning }]),
        person('b', [{ shift: morning }], leave),
        person('c', [{ shift: morning }], leave),
        person('d', [{ shift: morning }]),
      ],
      absentIds: ['a', 'b'],
    });
    expect(cell(plan, 'morning')).toEqual({
      date: SUNDAY,
      shiftId: 'morning',
      planned: 4,
      onLeave: 2,
      absent: 1,
      present: 1,
      minimum: 4,
      missing: 3,
    });
  });

  it('follows the latest assignment and the working days of the shift', () => {
    const people = [person('a', [{ shift: morning }, { shift: night, from: SUNDAY }])];
    const plan = run({ people, days: 7 });
    expect(cell(plan, 'morning')?.planned).toBe(0);
    expect(cell(plan, 'night')?.planned).toBe(1);
    // Friday and Saturday are days off, so the shift is not in the grid.
    expect(cell(plan, 'night', addRotaDays(SUNDAY, 5))).toBeUndefined();
    expect(plan.gaps).toEqual([]);
  });

  it('uses the given minimum, except for a shift that has ended', () => {
    const ended = { ...evening, to: '2026-12-31' };
    const plan = run({
      shifts: [morning, ended],
      minimums: [
        { shiftId: 'morning', staff: 2 },
        { shiftId: 'evening', staff: 2 },
      ],
    });
    expect(cell(plan, 'morning')?.missing).toBe(2);
    expect(cell(plan, 'evening')).toBeUndefined();
    expect(plan.gaps[0].blocked).toBeNull();
  });

  it('needs nobody on a holiday unless asked', () => {
    const input = {
      people: [person('a', [{ shift: morning }])],
      absentIds: ['a'],
      minimums: [{ shiftId: 'morning', staff: 3 }],
      holidays: [{ date: SUNDAY, name: 'Test' }],
    };
    expect(run(input).gaps).toEqual([]);
    expect(run(input).holidays).toHaveLength(1);
    expect(run({ ...input, staffHolidays: true }).gaps[0].missing).toBe(3);
  });
});

describe('replacements', () => {
  const away = person('away', [{ shift: morning }]);
  const first = (candidate: StaffingPerson) =>
    run({ people: [away, candidate], absentIds: ['away'], shifts: [morning] }).gaps[0].candidates[0];

  it('orders by points and shows the figures', () => {
    const friday = shift('friday', 8, 16, [5]);
    const plan = run({
      people: [away, person('high', [], { points: 4 }), person('low', [{ shift: friday }])],
      absentIds: ['away'],
    });
    expect(plan.gaps[0].candidates).toEqual([
      { employeeId: 'low', points: 0, restBefore: (24 + 16) * 60, restAfter: 112 * 60, run: 1 },
      { employeeId: 'high', points: 4, restBefore: null, restAfter: null, run: 1 },
    ]);
    expect(plan.gaps[0].suggested).toEqual(['low']);
  });

  it('gives the reason when nobody fits', () => {
    const saturdayNight = shift('saturday', 22, 6, [6]);
    const mondayEarly = shift('monday', 2, 10, [1]);
    const sixDays = shift('six', 8, 16, [1, 2, 3, 4, 5, 6]);
    const leave = { leaves: [{ from: SUNDAY, to: SUNDAY }] };
    const cases: [string, StaffingPerson][] = [
      ['leave', person('b', [{ shift: evening }], leave)],
      ['works', person('b', [{ shift: evening }])],
      ['not_started', person('b', [], { startDate: '2027-02-01' })],
      ['rest', person('b', [{ shift: saturdayNight }])],
      ['rest', person('b', [{ shift: mondayEarly }])],
      ['days', person('b', [{ shift: sixDays }])],
    ];
    for (const [reason, candidate] of cases) {
      const { gaps } = run({
        people: [candidate],
        shifts: [morning],
        minimums: [{ shiftId: 'morning', staff: 1 }],
      });
      expect(gaps[0].candidates).toEqual([]);
      expect(gaps[0].blocked).toEqual({ reason, count: 1 });
    }
  });

  it('accepts exactly 11 hours of rest and exactly six days', () => {
    const until21 = shift('until21', 13, 21, [6]);
    const fiveDays = shift('five', 8, 16, [2, 3, 4, 5, 6]);
    expect(first(person('b', [{ shift: until21 }])).restBefore).toBe(660);
    expect(first(person('b', [{ shift: fiveDays }])).run).toBe(6);
  });

  it('counts earlier suggestions before suggesting the next day', () => {
    // One free person cannot take a night and the following morning.
    const plan = run({
      days: 2,
      people: [person('free', [])],
      shifts: [shift('sunday', 22, 6, [7]), shift('monday', 8, 16, [1])],
      minimums: [
        { shiftId: 'sunday', staff: 1 },
        { shiftId: 'monday', staff: 1 },
      ],
    });
    expect(plan.gaps.map(({ candidateCount }) => candidateCount)).toEqual([1, 1]);
    expect(plan.gaps.map(({ suggested }) => suggested)).toEqual([['free'], []]);
  });

  it('keeps the only possible person for the shift that needs them', () => {
    // Taking the lowest points first would leave the morning empty.
    const tired = person('b', [{ shift: shift('late', 14, 22, [6]) }], { points: 9 });
    const plan = run({
      people: [person('a', []), tired],
      shifts: [night, morning],
      minimums: [
        { shiftId: 'morning', staff: 1 },
        { shiftId: 'night', staff: 1 },
      ],
    });
    const suggested = Object.fromEntries(plan.gaps.map((gap) => [gap.shiftId, gap.suggested]));
    expect(suggested).toEqual({ morning: ['a'], night: ['b'] });
  });
});

/** Small repeatable generator, so that a failure can be replayed. */
function random(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * max);
  };
}

function randomInput(seed: number): StaffingInput {
  const pick = random(seed);
  const shifts = Array.from({ length: 2 + pick(3) }, (_, index) => {
    const start = pick(24);
    const days = EVERY_DAY.filter(() => pick(4) > 0);
    return shift(`s${index}`, start, (start + 6 + pick(5)) % 24, days.length ? days : [1]);
  });
  const people = Array.from({ length: 3 + pick(8) }, (_, index) => {
    const day = addRotaDays(SUNDAY, pick(10));
    return person(
      `p${index}`,
      Array.from({ length: pick(3) }, () => {
        const from = addRotaDays(SUNDAY, pick(20) - 12);
        return {
          shift: shifts[pick(shifts.length)],
          from,
          to: pick(2) ? addRotaDays(from, pick(9)) : null,
        };
      }),
      {
        points: pick(12) / 2,
        leaves: pick(3) ? [] : [{ from: day, to: addRotaDays(day, pick(4)) }],
        startDate: pick(6) ? '2025-01-01' : addRotaDays(SUNDAY, pick(10)),
      },
    );
  });
  return {
    from: SUNDAY,
    days: 1 + pick(14),
    shifts,
    people,
    absentIds: people.filter(() => pick(4) === 0).map(({ id }) => id),
    minimums: shifts.filter(() => pick(2)).map(({ id }) => ({ shiftId: id, staff: pick(5) })),
    holidays: [{ date: addRotaDays(SUNDAY, pick(14)), name: 'Test' }],
    staffHolidays: pick(2) === 1,
  };
}

/** Written apart from the code under test: intervals in minutes, no shared helper. */
function brokenRules(input: StaffingInput, plan: StaffingPlan): string[] {
  const broken: string[] = [];
  const shifts = new Map(input.shifts.map((shift) => [shift.id, shift]));
  const suggestedShifts = (gaps: StaffingPlan['gaps']) => gaps.map((gap) => shifts.get(gap.shiftId)!);
  const dates = Array.from({ length: input.days + 16 }, (_, i) => addRotaDays(SUNDAY, i - 8));
  for (const { id, leaves, startDate, assignments } of input.people) {
    const away = (date: string) => leaves.some(({ from, to }) => from <= date && date <= to);
    const days = dates.map((date) => {
      const gaps = plan.gaps.filter((gap) => gap.date === date && gap.suggested.includes(id));
      const latest = [...assignments]
        .sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0))
        .find(({ from, to }) => from <= date && (!to || to >= date));
      const own =
        latest && latest.shift.workingDays.includes(rotaWeekday(date)) && !away(date) ? [latest.shift] : [];
      const added = suggestedShifts(gaps);
      if (gaps.length && (away(date) || input.absentIds.includes(id) || startDate > date)) {
        broken.push(`${id} is away on ${date}`);
      }
      if (gaps.length && own.length + added.length !== 1) broken.push(`${id} twice on ${date}`);
      return { suggested: gaps.length > 0, worked: [...own, ...added] };
    });
    days.forEach(({ suggested }, index) => {
      if (!suggested) return;
      let [first, last] = [index, index];
      while (days[first - 1]?.worked.length) first -= 1;
      while (days[last + 1]?.worked.length) last += 1;
      if (last - first + 1 > 6) broken.push(`${id} over six days at ${dates[index]}`);
      const span = (at: number) =>
        (days[at]?.worked ?? []).map(({ startMinute, endMinute }) => {
          const start = at * 1440 + startMinute;
          return [start, start + ((endMinute - startMinute + 1440) % 1440 || 1440)];
        });
      const [[start, end]] = span(index);
      for (const [, before] of span(index - 1)) {
        if (start - before < 660) broken.push(`${id} short rest before ${dates[index]}`);
      }
      for (const [after] of span(index + 1)) {
        if (after - end < 660) broken.push(`${id} short rest after ${dates[index]}`);
      }
    });
  }
  return broken;
}

/** Most places that can be filled on one day, by trying every choice. */
function mostFilled(gaps: StaffingPlan['gaps']): number {
  const slots = gaps.flatMap((gap) =>
    Array.from({ length: Math.min(gap.missing, gap.candidateCount) }, () =>
      gap.candidates.map(({ employeeId }) => employeeId),
    ),
  );
  const fill = (index: number, used: Set<string>): number => {
    if (index === slots.length) return 0;
    const free = slots[index].filter((id) => !used.has(id));
    return Math.max(fill(index + 1, used), ...free.map((id) => 1 + fill(index + 1, new Set([...used, id]))));
  };
  return fill(0, new Set());
}

describe('random rounds', () => {
  it('never suggests something that breaks a rule', () => {
    let suggestions = 0;
    for (let seed = 1; seed <= 800; seed += 1) {
      const input = randomInput(seed);
      const plan = simulateStaffing(input);
      const broken = brokenRules(input, plan);
      if (broken.length > 0) throw new Error(`seed ${seed}: ${broken.join(', ')}`);
      for (const gap of plan.gaps) {
        const names = gap.candidates.map(({ employeeId }) => employeeId);
        expect(gap.suggested.length).toBeLessThanOrEqual(gap.missing);
        if (gap.candidateCount === names.length) {
          expect(names).toEqual(expect.arrayContaining(gap.suggested));
        }
        suggestions += gap.suggested.length;
      }
    }
    expect(suggestions).toBeGreaterThan(500);
  });

  it('fills as many places as possible on a single day', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const input = randomInput(seed);
      const people = input.people.slice(0, 5);
      const ids = people.map(({ id }) => id);
      const absentIds = input.absentIds.filter((id) => ids.includes(id));
      const minimums = input.shifts.slice(0, 3).map(({ id }) => ({ shiftId: id, staff: 2 }));
      const plan = simulateStaffing({ ...input, people, absentIds, minimums, days: 1 });
      const filled = plan.gaps.reduce((sum, { suggested }) => sum + suggested.length, 0);
      expect(filled).toBe(mostFilled(plan.gaps));
    }
  });
});

describe('request', () => {
  const id = (last: number) => `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`;
  const body = { branchId: id(1), from: SUNDAY, days: 7 };

  it('fills the defaults and refuses what is out of range', () => {
    expect(staffingRequestSchema.parse(body)).toEqual({
      ...body,
      absentIds: [],
      minimums: [],
      staffHolidays: false,
    });
    const many = Array.from({ length: 31 }, (_, index) => id(index));
    for (const wrong of [
      { days: 0 },
      { days: 15 },
      { absentIds: many },
      { absentIds: [id(2), id(2)] },
      { minimums: [{ shiftId: id(2), staff: -1 }] },
      { from: '2027-02-30' },
    ]) {
      expect(staffingRequestSchema.safeParse({ ...body, ...wrong }).success).toBe(false);
    }
  });
});
