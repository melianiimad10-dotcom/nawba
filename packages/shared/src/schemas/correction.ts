import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import {
  attendanceDateSchema,
  attendanceEventTypeSchema,
} from './attendance';

export const requestStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);

export type RequestStatus = z.infer<typeof requestStatusSchema>;

export const createCorrectionSchema = z.object({
  type: attendanceEventTypeSchema,
  occurredAt: z.string().datetime(),
  reason: z.string().min(10).max(500),
});

export type CreateCorrectionInput = z.infer<
  typeof createCorrectionSchema
>;

export const decideRequestSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().max(500).optional(),
});

export type DecideRequestInput = z.infer<typeof decideRequestSchema>;

export const listCorrectionsQuerySchema = paginationSchema.extend({
  status: requestStatusSchema.optional(),
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type ListCorrectionsQuery = z.infer<
  typeof listCorrectionsQuerySchema
>;
