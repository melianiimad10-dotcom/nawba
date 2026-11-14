import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';

export const auditLogQuerySchema = paginationSchema.extend({
  action: z.string().max(120).optional(),
  entityType: z.string().max(120).optional(),
  entityId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
