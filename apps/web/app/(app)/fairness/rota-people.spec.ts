import type { RotaPreviewDto } from '@nawba/shared';
import { hasConsistentPeople } from './rota-people';

/** Synthetic data only: no real employees. */
const person = (id: string) => ({ id, name: `Test ${id}`, number: `T-${id}` });
const total = (employeeId: string) => ({ employeeId, before: 1, after: 2 });
const assign = (employeeId: string, shiftId = 'shift-a') => ({ shiftId, employeeId, points: 1 });
const week = (assignments: ReturnType<typeof assign>[], from = '2027-01-04', to = '2027-01-10') => ({
  from,
  to,
  assignments,
  missing: [],
});

const valid = () => ({
  digest: 'abc123',
  employees: [person('emp-1'), person('emp-2')],
  excluded: [person('emp-3')],
  plan: {
    totals: [total('emp-1'), total('emp-2')],
    weeks: [week([assign('emp-1'), assign('emp-2', 'shift-b')])],
  },
});

type Draft = ReturnType<typeof valid>;
const check = (value: unknown) => hasConsistentPeople(value as RotaPreviewDto);
const changed = (change: (value: Draft) => void) => {
  const value = valid();
  change(value);
  return check(value);
};

describe('hasConsistentPeople', () => {
  it('accepts a consistent proposal', () => {
    expect(check(valid())).toBe(true);
  });

  it('accepts an employee without any assignment', () => {
    expect(changed((v) => { v.plan.weeks = [week([assign('emp-1')])]; })).toBe(true);
  });

  it('accepts the same person in different weeks', () => {
    expect(
      changed((v) => {
        v.plan.weeks = [
          week([assign('emp-1')]),
          week([assign('emp-1')], '2027-01-11', '2027-01-17'),
        ];
      }),
    ).toBe(true);
  });

  it('accepts an empty team', () => {
    expect(
      changed((v) => {
        v.employees = [];
        v.excluded = [];
        v.plan.totals = [];
        v.plan.weeks = [week([])];
      }),
    ).toBe(true);
  });

  it('rejects a body that fails the structure check first', () => {
    expect(check({})).toBe(false);
    expect(changed((v) => { v.plan.weeks = []; })).toBe(false);
  });

  it.each<[string, (value: Draft) => void]>([
    ['empty employee id', (v) => { v.employees[0] = person(''); v.plan.totals[0] = total(''); }],
    ['empty excluded id', (v) => { v.excluded[0] = person(''); }],
    ['duplicate employee id', (v) => { v.employees.push(person('emp-1')); }],
    ['duplicate excluded id', (v) => { v.excluded.push(person('emp-3')); }],
    ['employee also excluded', (v) => { v.excluded.push(person('emp-1')); }],
    ['total missing for an employee', (v) => { v.plan.totals = [total('emp-1')]; }],
    ['total repeated', (v) => { v.plan.totals.push(total('emp-1')); }],
    ['total for an unknown person', (v) => { v.plan.totals.push(total('ghost')); }],
    ['total for an excluded person', (v) => { v.plan.totals.push(total('emp-3')); }],
    ['total swapped for an unknown person', (v) => { v.plan.totals = [total('emp-1'), total('ghost')]; }],
    ['total swapped for an excluded person', (v) => { v.plan.totals = [total('emp-1'), total('emp-3')]; }],
    ['assignment to an unknown employee', (v) => { v.plan.weeks = [week([assign('ghost')])]; }],
    ['assignment to an excluded employee', (v) => { v.plan.weeks = [week([assign('emp-3')])]; }],
    ['assignment with empty employee id', (v) => { v.plan.weeks = [week([assign('')])]; }],
    ['same employee twice in one week', (v) => { v.plan.weeks = [week([assign('emp-1'), assign('emp-1', 'shift-b')])]; }],
    [
      'duplicate in a later week only',
      (v) => {
        v.plan.weeks = [
          week([assign('emp-1')]),
          week([assign('emp-2'), assign('emp-2', 'shift-b')], '2027-01-11', '2027-01-17'),
        ];
      },
    ],
  ])('rejects %s', (_label, change) => {
    expect(changed(change)).toBe(false);
  });
});
