import { z } from 'zod';
import type { StaffingPlan } from '../rota/staffing';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const STAFFING_MAX_DAYS = 14;
export const STAFFING_MAX_ABSENT = 30;
export const STAFFING_MAX_DAYS_AHEAD = 90;
const MAX_PLACES = 100;

export const staffingRequestSchema = z.object({
  branchId: uuidSchema,
  from: attendanceDateSchema,
  days: z.coerce.number().int().min(1).max(STAFFING_MAX_DAYS),
  absentIds: z
    .array(uuidSchema)
    .max(STAFFING_MAX_ABSENT)
    .refine((ids) => new Set(ids).size === ids.length, 'Each person must appear once')
    .default([]),
  /** A shift left out needs the number of people planned on each day. */
  minimums: z
    .array(
      z.object({ shiftId: uuidSchema, staff: z.coerce.number().int().min(0).max(50) }),
    )
    .max(50)
    .refine(
      (items) => new Set(items.map(({ shiftId }) => shiftId)).size === items.length,
      'Each shift must appear once',
    )
    .refine(
      (items) => items.reduce((sum, { staff }) => sum + staff, 0) <= MAX_PLACES,
      'Too many places',
    )
    .default([]),
  /** Treat public holidays as ordinary days. By default they need nobody. */
  staffHolidays: z.boolean().default(false),
});
export type StaffingRequest = z.infer<typeof staffingRequestSchema>;

export interface StaffingDto extends StaffingPlan {
  shifts: { id: string; name: string; startMinute: number; endMinute: number }[];
  /** Only the people named in the result. */
  people: { id: string; name: string; number: string }[];
}
