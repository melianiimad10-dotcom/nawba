import { z } from 'zod';
import { attendanceDateSchema } from './attendance';

export const HOLIDAY_YEARS = { first: 2020, last: 2100 } as const;
/** One request may add a whole year at once. */
const MAX_HOLIDAYS_ADDED = 30;

/** Who may change the list. Everyone in the organization reads it. */
export const HOLIDAY_MANAGER_ROLES = [
  'super_admin',
  'company_admin',
  'hr_manager',
] as const;

/**
 * Algerian legal days whose date never changes. Religious days follow the
 * moon, so the company enters them. To be checked against the official text.
 */
export const FIXED_HOLIDAYS = [
  { key: 'newYear', monthDay: '01-01' },
  { key: 'yennayer', monthDay: '01-12' },
  { key: 'labour', monthDay: '05-01' },
  { key: 'independence', monthDay: '07-05' },
  { key: 'revolution', monthDay: '11-01' },
] as const;
export type FixedHolidayKey = (typeof FIXED_HOLIDAYS)[number]['key'];

const yearSchema = z.coerce
  .number()
  .int()
  .min(HOLIDAY_YEARS.first)
  .max(HOLIDAY_YEARS.last);

export const holidayQuerySchema = z.object({ year: yearSchema });
export type HolidayQuery = z.infer<typeof holidayQuerySchema>;

const holidayDaySchema = z.object({
  date: attendanceDateSchema.refine(
    (date) => yearSchema.safeParse(date.slice(0, 4)).success,
    'Year out of range',
  ),
  name: z.string().trim().min(2).max(80),
});

export const addHolidaysSchema = z.object({
  days: z
    .array(holidayDaySchema)
    .min(1)
    .max(MAX_HOLIDAYS_ADDED)
    .refine(
      (days) => new Set(days.map(({ date }) => date)).size === days.length,
      'Each date must appear once',
    ),
});
export type AddHolidaysInput = z.infer<typeof addHolidaysSchema>;

export interface HolidayDto {
  id: string;
  /** YYYY-MM-DD, a calendar day of the organization. */
  date: string;
  name: string;
}

export interface AddedHolidaysDto {
  added: HolidayDto[];
  /** Months (YYYY-MM) with approved or paid payslips: those do not change. */
  issuedMonths: string[];
}
