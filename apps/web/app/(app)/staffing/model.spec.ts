import type { FairnessRow, StaffingCell, StaffingDto, StaffingGap } from '@nawba/shared';
import { staffingCopy } from './copy';
import { cellState, clock, duration, facts, matching, toggle, toRequest, totals } from './model';

const cell = (more: Partial<StaffingCell>): StaffingCell => ({
  date: '2027-01-03',
  shiftId: 's',
  planned: 2,
  onLeave: 0,
  absent: 0,
  present: 2,
  minimum: 2,
  missing: 0,
  ...more,
});
const row = (employeeId: string, employeeName: string): FairnessRow => ({
  employeeId,
  employeeName,
  employeeNumber: `N-${employeeId}`,
  nights: 0,
  weekendDays: 0,
  points: 0,
  newcomer: false,
});

describe('staffing model', () => {
  it('sends only the minimums that were typed, zero included', () => {
    const values = {
      branchId: 'b',
      from: '2027-01-03',
      days: 7,
      absentIds: ['a'],
      staffHolidays: false,
    };
    expect(toRequest({ ...values, minimums: { one: '', two: '0', three: '4' } })).toEqual({
      ...values,
      minimums: [
        { shiftId: 'two', staff: 0 },
        { shiftId: 'three', staff: 4 },
      ],
    });
  });

  it('stops at 30 people and always lets one out', () => {
    const full = Array.from({ length: 30 }, (_, index) => String(index));
    expect(toggle(full, 'new')).toEqual(full);
    expect(toggle(full, '4')).toHaveLength(29);
    expect(toggle([], 'new')).toEqual(['new']);
  });

  it('searches names and numbers and keeps chosen people', () => {
    const rows = [row('1', 'Amina'), row('2', 'Karim'), row('3', 'Lina')];
    const found = (chosen: string[], text: string) =>
      matching(rows, chosen, text).map(({ employeeId }) => employeeId);
    expect(found([], ' AMI ')).toEqual(['1']);
    expect(found(['3'], 'n-2')).toEqual(['2', '3']);
    expect(found([], '')).toHaveLength(3);
  });

  it('names the state of a cell', () => {
    expect(cellState(cell({ missing: 1 }), true)).toBe('short');
    expect(cellState(cell({}), true)).toBe('covered');
    expect(cellState(cell({ minimum: 0 }), true)).toBe('holiday');
    expect(cellState(cell({ minimum: 0 }), false)).toBe('notNeeded');
  });

  it('adds up the places and the suggestions', () => {
    const gap = (missing: number, suggested: string[]) => ({ missing, suggested }) as StaffingGap;
    const result = { gaps: [gap(2, ['a']), gap(1, [])] } as StaffingDto;
    expect(totals(result)).toEqual({ gaps: 2, places: 3, found: 1 });
  });

  it('explains a candidate in each language', () => {
    expect([clock(485), duration(660, 'fr'), duration(690, 'en')]).toEqual([
      '08:05',
      '11 h',
      '11 h 30 min',
    ]);
    const candidate = { employeeId: 'a', points: 1, restBefore: 660, restAfter: null, run: 3 };
    for (const locale of ['fr', 'en', 'ar'] as const) {
      const lines = facts(candidate, staffingCopy[locale], locale);
      expect(lines).toHaveLength(4);
      expect(lines.join(' ')).toContain('11');
      expect(lines.join(' ')).not.toMatch(/[{}]/);
    }
  });
});
