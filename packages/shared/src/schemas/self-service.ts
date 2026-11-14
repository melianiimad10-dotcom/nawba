import { z } from 'zod';
import {
  attendanceDateSchema,
  attendanceEventTypeSchema,
} from './attendance';

export const selfAttendanceEventSchema = z.object({
  type: attendanceEventTypeSchema,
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

export const updateMyProfileSchema = z.object({
  phone: z.string().max(30).optional(),
  address: z.string().max(255).optional(),
  emergencyContactName: z.string().max(160).optional(),
  emergencyContactPhone: z.string().max(30).optional(),
});

export type UpdateMyProfileInput = z.infer<
  typeof updateMyProfileSchema
>;
