import { z } from 'zod';
import { uuidSchema } from './common';

/**
 * Raw actions recorded on the attendance timeline. Breaks and temporary
 * exits use different closing actions so reports can total them separately.
 */
export const attendanceEventTypeSchema = z.enum([
  'check_in',
  'check_out',
  'break_start',
  'break_end',
  'temporary_exit',
  'return',
]);

export const attendanceSourceSchema = z.enum([
  'kiosk',
  'mobile',
  'web',
  'manual',
  'rfid',
  'pin',
  'qr',
]);

/**
 * A status describes the day after calculation. Leave is applied separately
 * from event pairing, so a leave day needs no synthetic clock event.
 */
export const attendanceStatusSchema = z.enum([
  'present',
  'late',
  'absent',
  'on_leave',
  'missing_checkout',
  // Only while the day runs, never stored: shift not started, shift not over.
  'scheduled',
  'working',
  'incomplete',
  'off',
]);

/**
 * A calendar label in the organization’s time zone. Keep it as a string
 * until the time zone is known.
 */
export const attendanceDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'This day does not exist');

/**
 * Manager entry permits an explicit target and timestamp. Self-service
 * uses a separate contract to derive the target from the active session.
 * The source is not a choice: the server seals these events as manual.
 */
export const createAttendanceEventSchema = z.object({
  employeeId: uuidSchema,
  type: attendanceEventTypeSchema,
  occurredAt: z.string().datetime().optional(),
  reason: z.string().max(500).optional(),
});

/**
 * The optional employee filter narrows the authorized result set.
 * An omitted filter still requires the service to apply its scope.
 */
export const attendanceEventsQuerySchema = z.object({
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export const attendanceDashboardQuerySchema = z.object({
  date: attendanceDateSchema.optional(),
  branchId: uuidSchema.optional(),
});

/**
 * Identify one employee and workday. The service derives the shift
 * window so clients cannot choose which recorded events to include.
 */
export const recalculateAttendanceSchema = z.object({
  employeeId: uuidSchema,
  date: attendanceDateSchema,
});

export type AttendanceEventType = z.infer<typeof attendanceEventTypeSchema>;
export type AttendanceSource = z.infer<typeof attendanceSourceSchema>;
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
export type CreateAttendanceEventInput = z.infer<
  typeof createAttendanceEventSchema
>;
export type AttendanceEventsQuery = z.infer<
  typeof attendanceEventsQuerySchema
>;
export type AttendanceDashboardQuery = z.infer<
  typeof attendanceDashboardQuerySchema
>;
export type RecalculateAttendanceInput = z.infer<
  typeof recalculateAttendanceSchema
>;

export interface AttendanceEventDto {
  id: string;
  employeeId: string;
  type: AttendanceEventType;
  source: AttendanceSource;
  occurredAt: string;
  deviceId?: string;
  reason?: string;
}

/**
 * A missing punch is represented by null. Preserve that distinction
 * when exporting a row because midnight is a valid recorded time.
 */
export interface AttendanceRow {
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string;
  branchName: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  breakMinutes: number;
  workedMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  status: AttendanceStatus;
}

export interface AttendanceDashboard {
  date: string;
  totalEmployees: number;
  present: number;
  late: number;
  absent: number;
  missingCheckout: number;
  off: number;
  totalWorkedMinutes: number;
  rows: AttendanceRow[];
}
