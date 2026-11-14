import { z } from 'zod';
import { uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';

export const attendanceReportQuerySchema = z.object({
  from: attendanceDateSchema,
  to: attendanceDateSchema,
  branchId: uuidSchema.optional(),
  employeeId: uuidSchema.optional(),
  format: z.enum(['json', 'csv', 'xls']).default('json'),
});

export type AttendanceReportQuery = z.infer<
  typeof attendanceReportQuerySchema
>;
