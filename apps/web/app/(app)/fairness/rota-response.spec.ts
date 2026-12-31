import { isApplied, isCalendarDay, isPreview } from './rota-response';

/** Synthetic data only: no real employees. */
const week = (from = '2027-01-04', to = '2027-01-10') => ({
  from,
  to,
  assignments: [{ shiftId: 'shift-a', employeeId: 'emp-1', points: 2 }],
  missing: [{ shiftId: 'shift-b', staff: 1 }],
});

const valid = () => ({
  digest: 'abc123',
  employees: [
    { id: 'emp-1', name: 'Test One', number: 'T-001' },
    { id: 'emp-2', name: 'Test Two', number: 'T-002' },
  ],
  excluded: [{ id: 'emp-3', name: 'Test Three', number: 'T-003' }],
  plan: {
    totals: [
      { employeeId: 'emp-1', before: 4, after: 6 },
      { employeeId: 'emp-2', before: 5, after: 5 },
    ],
    weeks: [week()],
  },
});

type Mutable = ReturnType<typeof valid> & Record<string, unknown>;
const broken = (change: (value: Mutable) => void): unknown => {
  const value = valid() as Mutable;
  change(value);
  return value;
};

describe('isApplied', () => {
  it.each([0, 1, 42, Number.MAX_SAFE_INTEGER])('accepts created = %p', (created) => {
    expect(isApplied({ created })).toBe(true);
  });

  it.each([
    ['empty object', {}],
    ['null', null],
    ['undefined', undefined],
    ['array', [3]],
    ['string count', { created: '3' }],
    ['negative', { created: -1 }],
    ['fraction', { created: 1.5 }],
    ['NaN', { created: Number.NaN }],
    ['infinity', { created: Number.POSITIVE_INFINITY }],
    ['unsafe integer', { created: Number.MAX_SAFE_INTEGER + 1 }],
  ])('rejects %s', (_label, value) => {
    expect(isApplied(value)).toBe(false);
  });
});

describe('isCalendarDay', () => {
  it.each(['2027-01-04', '2028-02-29', '2027-12-31', '0099-01-01'])('accepts %s', (day) => {
    expect(isCalendarDay(day)).toBe(true);
  });

  it.each(['2027-02-29', '2027-13-01', '2027-04-31', '2027-1-4', '2027-01-04T00:00', '', 20270104])(
    'rejects %p',
    (day) => {
      expect(isCalendarDay(day)).toBe(false);
    },
  );
});

describe('isPreview', () => {
  it('accepts a complete proposal', () => {
    expect(isPreview(valid())).toBe(true);
  });

  it('accepts empty people, totals, assignments and missing lists', () => {
    const value = valid();
    value.employees = [];
    value.excluded = [];
    value.plan.totals = [];
    value.plan.weeks = [{ ...week(), assignments: [], missing: [] }];
    expect(isPreview(value)).toBe(true);
  });

  it('accepts eight weeks', () => {
    const value = valid();
    value.plan.weeks = Array.from({ length: 8 }, () => week());
    expect(isPreview(value)).toBe(true);
  });

  it.each([
    ['empty object', {}],
    ['null', null],
    ['array', []],
  ])('rejects %s', (_label, value) => {
    expect(isPreview(value)).toBe(false);
  });

  it.each<[string, (value: Mutable) => void]>([
    ['missing digest', (v) => { delete (v as Partial<Mutable>).digest; }],
    ['empty digest', (v) => { v.digest = ''; }],
    ['numeric digest', (v) => { (v as Record<string, unknown>).digest = 7; }],
    ['employees not an array', (v) => { (v as Record<string, unknown>).employees = {}; }],
    ['employee without number', (v) => { (v.employees as unknown[])[0] = { id: 'e', name: 'n' }; }],
    ['employee numeric id', (v) => { (v.employees as unknown[])[0] = { id: 1, name: 'n', number: 'x' }; }],
    ['employee null', (v) => { (v.employees as unknown[])[0] = null; }],
    ['excluded missing', (v) => { delete (v as Partial<Mutable>).excluded; }],
    ['excluded bad entry', (v) => { (v.excluded as unknown[])[0] = { id: 'e', name: 3, number: 'x' }; }],
    ['plan missing', (v) => { delete (v as Partial<Mutable>).plan; }],
    ['plan is array', (v) => { (v as Record<string, unknown>).plan = []; }],
    ['totals missing', (v) => { delete (v.plan as Partial<Mutable['plan']>).totals; }],
    ['total string after', (v) => { (v.plan.totals as unknown[])[0] = { employeeId: 'e', before: 1, after: '2' }; }],
    ['total NaN before', (v) => { (v.plan.totals as unknown[])[0] = { employeeId: 'e', before: Number.NaN, after: 2 }; }],
    ['weeks missing', (v) => { delete (v.plan as Partial<Mutable['plan']>).weeks; }],
    ['zero weeks', (v) => { v.plan.weeks = []; }],
    ['nine weeks', (v) => { v.plan.weeks = Array.from({ length: 9 }, () => week()); }],
    ['week impossible from', (v) => { v.plan.weeks = [week('2027-02-30')]; }],
    ['week badly formatted to', (v) => { v.plan.weeks = [week('2027-01-04', '10/01/2027')]; }],
    ['week without assignments', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), assignments: undefined }; }],
    ['assignment without points', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), assignments: [{ shiftId: 's', employeeId: 'e' }] }; }],
    ['assignment numeric shiftId', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), assignments: [{ shiftId: 1, employeeId: 'e', points: 1 }] }; }],
    ['week without missing', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), missing: null }; }],
    ['missing string staff', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), missing: [{ shiftId: 's', staff: '1' }] }; }],
    ['week null', (v) => { (v.plan.weeks as unknown[])[0] = null; }],
    ['excluded not an array', (v) => { (v as Record<string, unknown>).excluded = 'none'; }],
    ['totals not an array', (v) => { (v.plan as Record<string, unknown>).totals = {}; }],
    ['total null', (v) => { (v.plan.totals as unknown[])[0] = null; }],
    ['missing entry null', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), missing: [null] }; }],
    ['assignment without employeeId', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), assignments: [{ shiftId: 's', points: 1 }] }; }],
    ['assignment infinite points', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), assignments: [{ shiftId: 's', employeeId: 'e', points: Number.POSITIVE_INFINITY }] }; }],
    ['missing NaN staff', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), missing: [{ shiftId: 's', staff: Number.NaN }] }; }],
    ['week numeric from', (v) => { (v.plan.weeks as unknown[])[0] = { ...week(), from: 20270104 }; }],
  ])('rejects %s', (_label, change) => {
    expect(isPreview(broken(change))).toBe(false);
  });
});
