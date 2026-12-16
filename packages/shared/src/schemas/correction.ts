import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import {
  attendanceDateSchema,
  attendanceEventTypeSchema,
} from './attendance';

/**
 * Shared lifecycle vocabulary for corrections, leave and overtime.
 * The set of states visible in history exceeds the set of review actions.
 */
export const requestStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);

export type RequestStatus = z.infer<typeof requestStatusSchema>;

/**
 * Describe the requested event and its actual occurrence time.
 * Submission time alone would place historical adjustments on the wrong day.
 */
export const createCorrectionSchema = z.object({
  type: attendanceEventTypeSchema,
  occurredAt: z.string().datetime(),
  reason: z.string().min(10).max(500),
});

export type CreateCorrectionInput = z.infer<
  typeof createCorrectionSchema
>;

/**
 * A review resolves a request in one of two directions. Pending and
 * cancelled remain valid filters but cannot be submitted as decisions.
 */
export const decideRequestSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().max(500).optional(),
});

export type DecideRequestInput = z.infer<typeof decideRequestSchema>;

/** The three review queues share filters and paging but apply dates to different fields. */
export const requestListQuerySchema = paginationSchema.extend({
  status: requestStatusSchema.optional(),
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export const listCorrectionsQuerySchema = requestListQuerySchema;

export type ListCorrectionsQuery = z.infer<
  typeof listCorrectionsQuerySchema
>;
