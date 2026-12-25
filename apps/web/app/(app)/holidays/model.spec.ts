import { addHolidaysSchema, type AuthenticatedUser } from '@nawba/shared';
import { holidaysCopy } from './copy';
import {
  canManageHolidays,
  chosenYear,
  holidayDate,
  holidayName,
  missingFixedDays,
  within,
  yearChoices,
} from './model';

const day = (date: string, name = 'Day') => ({ id: date, date, name });

describe('public holidays', () => {
  it.each([
    ['2027', 2027],
    [undefined, 2026],
    ['', 2026],
    ['abc', 2026],
    ['1999', 2026],
    ['2027.5', 2026],
  ])('reads the year %s as %s', (value, year) => {
    expect(chosenYear(value, '2026-12-24')).toBe(year);
  });

  it('offers the years around today and the one on screen', () => {
    expect(yearChoices(2026, '2026-12-24')).toEqual([2024, 2025, 2026, 2027, 2028, 2029]);
    expect(yearChoices(2035, '2026-12-24').at(-1)).toBe(2035);
  });

  it('proposes only the fixed days that are missing, in a form the API accepts', () => {
    const missing = missingFixedDays(2027, [day('2027-01-01'), day('2027-05-01')], 'fr');
    expect(missing.map(({ date }) => date)).toEqual(['2027-01-12', '2027-07-05', '2027-11-01']);
    for (const locale of ['fr', 'en', 'ar'] as const) {
      const days = missingFixedDays(2027, [], locale);
      expect(addHolidaysSchema.safeParse({ days }).success).toBe(true);
    }
  });

  it('translates a proposed name but never one typed by hand', () => {
    const saved = day('2027-11-01', holidaysCopy.fr.fixed.revolution);
    expect(holidayName(saved, 'ar')).toBe(holidaysCopy.ar.fixed.revolution);
    expect(holidayName(day('2027-11-01', 'Fermeture'), 'ar')).toBe('Fermeture');
    expect(holidayName(day('2027-03-10', 'Aïd'), 'en')).toBe('Aïd');
  });

  it('keeps the days of a period, ends included', () => {
    const days = [day('2026-01-01'), day('2026-01-12'), day('2026-05-01')];
    expect(within(days, '2026-01-01', '2026-01-12')).toHaveLength(2);
  });

  it('shows the day as written, in any time zone', () => {
    expect(holidayDate('2026-11-01', 'en')).toBe('Sunday, November 1');
  });

  it('lets administrators and HR change the list, nobody else', () => {
    const allowed = ['company_admin', 'hr_manager', 'branch_manager', 'accountant', 'employee'].filter(
      (role) => canManageHolidays({ roles: [role] } as AuthenticatedUser),
    );
    expect(allowed).toEqual(['company_admin', 'hr_manager']);
  });
});
