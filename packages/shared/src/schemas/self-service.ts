import { z } from 'zod';
import {
  attendanceDateSchema,
  attendanceEventTypeSchema,
} from './attendance';

const attendanceOwnerSchema = z.object({
  organizationId: z.string().uuid(),
  employeeId: z.string().uuid(),
  userId: z.string().uuid(),
});
export type AttendanceOwner = z.infer<typeof attendanceOwnerSchema>;

/**
 * Offline retries can carry the owner captured when the event was queued.
 * That value guards against account changes on a shared device. The active
 * session remains the authority for the identity performing the action.
 */
export const selfAttendanceEventSchema = z.object({
  type: attendanceEventTypeSchema,
  expectedOwner: attendanceOwnerSchema.optional(),
  occurredAt: z.string().datetime().optional(),
  deviceId: z.string().max(120).optional(),
});

export type SelfAttendanceEventInput = z.infer<
  typeof selfAttendanceEventSchema
>;

export const selfAttendanceQuerySchema = z.object({
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type SelfAttendanceQuery = z.infer<
  typeof selfAttendanceQuerySchema
>;

/**
 * Only contact details are editable here. Employment and account
 * changes use their own routes and authorization policies.
 */
export const updateMyProfileSchema = z.object({
  phone: z.string().max(30).optional(),
  address: z.string().max(255).optional(),
  emergencyContactName: z.string().max(160).optional(),
  emergencyContactPhone: z.string().max(30).optional(),
});

export type UpdateMyProfileInput = z.infer<
  typeof updateMyProfileSchema
>;
