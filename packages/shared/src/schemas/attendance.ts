import { z } from 'zod';
import { uuidSchema } from './common';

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

export const attendanceStatusSchema = z.enum([
  'present',
  'late',
  'absent',
  'missing_checkout',
  'incomplete',
  'off',
]);

export const attendanceDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const createAttendanceEventSchema = z.object({
  employeeId: uuidSchema,
  type: attendanceEventTypeSchema,
  occurredAt: z.string().datetime().optional(),
  source: attendanceSourceSchema.default('manual'),
  deviceId: z.string().max(120).optional(),
  reason: z.string().max(500).optional(),
});

export const attendanceEventsQuerySchema = z.object({
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export const attendanceDashboardQuerySchema = z.object({
  date: attendanceDateSchema.optional(),
  branchId: uuidSchema.optional(),
});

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
