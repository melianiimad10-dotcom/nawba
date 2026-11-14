import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';
import { requestStatusSchema } from './correction';

export const createOvertimeRequestSchema = z.object({
  date: attendanceDateSchema,
  minutes: z.coerce.number().int().min(15).max(1440),
  reason: z.string().min(5).max(500),
});

export type CreateOvertimeRequestInput = z.infer<
  typeof createOvertimeRequestSchema
>;

export const listOvertimeQuerySchema = paginationSchema.extend({
  status: requestStatusSchema.optional(),
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type ListOvertimeQuery = z.infer<
  typeof listOvertimeQuerySchema
>;
