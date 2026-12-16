import { z } from 'zod';

import { attendanceDateSchema } from './attendance';
import { requestListQuerySchema } from './correction';

export const createOvertimeRequestSchema = z.object({
  date: attendanceDateSchema,
  minutes: z.coerce.number().int().min(15).max(1440),
  reason: z.string().min(5).max(500),
});

export type CreateOvertimeRequestInput = z.infer<
  typeof createOvertimeRequestSchema
>;

export const listOvertimeQuerySchema = requestListQuerySchema;

export type ListOvertimeQuery = z.infer<
  typeof listOvertimeQuerySchema
>;
