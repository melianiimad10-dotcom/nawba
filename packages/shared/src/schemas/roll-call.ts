import { z } from 'zod';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const ORGANIZATION_KINDS = ['company', 'school', 'restaurant', 'factory'] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];
export const organizationKindSchema = z.object({ kind: z.enum(ORGANIZATION_KINDS) });
export type OrganizationKindInput = z.infer<typeof organizationKindSchema>;

export const ABSENCE_REASONS = [
  'unknown',
  'sick',
  'family',
  'transport',
  'authorized',
  'other',
] as const;
export type AbsenceReason = (typeof ABSENCE_REASONS)[number];

/** A group is a department: a class, a team, a kitchen, a workshop. */
export const rollCallQuerySchema = z.object({
  branchId: uuidSchema.optional(),
  departmentId: uuidSchema.optional(),
  date: attendanceDateSchema.optional(),
});
export type RollCallQuery = z.infer<typeof rollCallQuerySchema>;

export const markPresentSchema = z.object({
  employeeIds: z.array(uuidSchema).min(1).max(200),
});
export type MarkPresentInput = z.infer<typeof markPresentSchema>;

export const absenceNoteSchema = z.object({
  employeeId: uuidSchema,
  date: attendanceDateSchema,
  reason: z.enum(ABSENCE_REASONS),
  justified: z.boolean(),
  note: z.string().trim().max(200).optional(),
});
export type AbsenceNoteInput = z.infer<typeof absenceNoteSchema>;

/** `missing` is expected and not there. `off` is not expected today. */
export type RollCallState = 'present' | 'late' | 'missing' | 'on_leave' | 'off' | 'waiting';

export interface RollCallPerson {
  id: string;
  name: string;
  number: string;
  groupId: string | null;
  state: RollCallState;
  /** ISO time of the first arrival that day. */
  arrivedAt: string | null;
  absence: { reason: AbsenceReason; justified: boolean; note: string | null } | null;
}

export interface RollCallGroup {
  id: string | null;
  name: string | null;
  branchId: string;
  branchName: string;
  expected: number;
  present: number;
  late: number;
  missing: number;
}

export interface RollCallDto {
  date: string;
  timezone: string;
  readAt: string;
  /** True only for today: a past day is read, not called. */
  open: boolean;
  totals: { expected: number; present: number; late: number; missing: number };
  groups: RollCallGroup[];
  /** Missing people first, then by name. */
  people: RollCallPerson[];
}
