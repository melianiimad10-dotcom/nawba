import type { EmployeeRecordSummary } from '../types/operations';
import { z } from 'zod';
import { uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';

/**
 * Minutes after local midnight make shifts independent of the calendar
 * date on which they run. Midnight is zero even on overnight shifts.
 */
const minuteOfDaySchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(1439);

/**
 * Match weekdayInTimeZone in the API. Monday is 1 and Sunday is 7,
 * which differs from the numbering returned by JavaScript getDay().
 */
const workingDaySchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(7);

/**
 * Treat weekdays as a set while retaining the submitted order.
 * Reject duplicates so a repeated day cannot mask a missing selection.
 */
const workingDaysSchema = z
  .array(workingDaySchema)
  .min(1)
  .max(7)
  .refine(
    (days) => new Set(days).size === days.length,
    'Working days must be unique',
  );

/**
 * An earlier end time denotes a shift finishing the next day. Equal
 * endpoints would be ambiguous between zero duration and a full day.
 * Fixed-width dates can be ordered lexically without a UTC conversion.
 */
export const createShiftSchema = z
  .object({
    organizationId: uuidSchema.optional(),
    branchId: uuidSchema,
    name: z.string().min(2).max(120),
    startMinute: minuteOfDaySchema,
    endMinute: minuteOfDaySchema,
    breakMinutes: z.coerce
      .number()
      .int()
      .min(0)
      .max(240)
      .default(0),
    graceMinutes: z.coerce
      .number()
      .int()
      .min(0)
      .max(120)
      .default(0),
    workingDays: workingDaysSchema.default([1, 2, 3, 4, 5]),
    overtimeEligible: z.boolean().default(false),
    effectiveFrom: attendanceDateSchema,
    effectiveTo: attendanceDateSchema.optional(),
  })
  .refine(
    (data) => data.startMinute !== data.endMinute,
    'Start and end times must differ',
  )
  .refine(
    (data) =>
      data.effectiveTo === undefined ||
      data.effectiveTo >= data.effectiveFrom,
    'Effective end must be on or after the start',
  );

export type CreateShiftInput = z.infer<typeof createShiftSchema>;

/**
 * Keep create-time defaults out of partial updates. Otherwise editing
 * the name could silently reset grace minutes or the working week.
 * A null end date explicitly reopens the effective period.
 */
export const updateShiftSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    startMinute: minuteOfDaySchema.optional(),
    endMinute: minuteOfDaySchema.optional(),
    breakMinutes: z.coerce
      .number()
      .int()
      .min(0)
      .max(240)
      .optional(),
    graceMinutes: z.coerce
      .number()
      .int()
      .min(0)
      .max(120)
      .optional(),
    workingDays: workingDaysSchema.optional(),
    overtimeEligible: z.boolean().optional(),
    effectiveFrom: attendanceDateSchema.optional(),
    effectiveTo: attendanceDateSchema.nullable().optional(),
  })
  .refine(
    (data) =>
      data.startMinute === undefined ||
      data.endMinute === undefined ||
      data.startMinute !== data.endMinute,
    'Start and end times must differ',
  );

export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;

export const listShiftsQuerySchema = z.object({
  branchId: uuidSchema.optional(),
  employeeId: uuidSchema.optional(),
  activeOn: attendanceDateSchema.optional(),
});

export type ListShiftsQuery = z.infer<typeof listShiftsQuerySchema>;

export const assignShiftSchema = z
  .object({
    employeeId: uuidSchema,
    shiftId: uuidSchema,
    effectiveFrom: attendanceDateSchema,
    effectiveTo: attendanceDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.effectiveTo === undefined ||
      data.effectiveTo >= data.effectiveFrom,
    'Effective end must be on or after the start',
  );

export type AssignShiftInput = z.infer<typeof assignShiftSchema>;

export const listShiftAssignmentsQuerySchema = z.object({
  employeeId: uuidSchema.optional(),
  shiftId: uuidSchema.optional(),
  branchId: uuidSchema.optional(),
});

export type ListShiftAssignmentsQuery = z.infer<
  typeof listShiftAssignmentsQuerySchema
>;

export interface ShiftDto {
  id: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  name: string;
  startMinute: number;
  endMinute: number;
  breakMinutes: number;
  graceMinutes: number;
  workingDays: number[];
  overtimeEligible: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  assignmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftAssignmentDto extends EmployeeRecordSummary {
  shiftId: string;
  shiftName: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
}
