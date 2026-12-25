import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';

/** First word of an action: what kind of thing changed. */
export const AUDIT_AREAS = [
  'account',
  'attendance',
  'absence',
  'leave',
  'overtime',
  'shift',
  'swap',
  'employee',
  'hr',
  'branch',
  'department',
  'organization',
  'holiday',
  'camera',
  'alert',
  'my_data',
] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

export const auditLogQuerySchema = paginationSchema.extend({
  area: z.enum(AUDIT_AREAS).optional(),
  action: z.string().max(120).optional(),
  entityType: z.string().max(120).optional(),
  entityId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
