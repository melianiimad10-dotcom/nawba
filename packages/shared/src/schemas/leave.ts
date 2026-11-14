import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';
import { requestStatusSchema } from './correction';

export const createLeaveTypeSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  paid: z.boolean().default(true),
  accrualDays: z.coerce.number().int().min(0).max(365).default(30),
});

export type CreateLeaveTypeInput = z.infer<
  typeof createLeaveTypeSchema
>;

export const createLeaveRequestSchema = z
  .object({
    leaveTypeId: uuidSchema,
    startDate: attendanceDateSchema,
    endDate: attendanceDateSchema,
    reason: z.string().min(5).max(500),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export type CreateLeaveRequestInput = z.infer<
  typeof createLeaveRequestSchema
>;

export const listLeaveQuerySchema = paginationSchema.extend({
  status: requestStatusSchema.optional(),
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
});

export type ListLeaveQuery = z.infer<typeof listLeaveQuerySchema>;

export const leaveBalancesQuerySchema = z.object({
  employeeId: uuidSchema.optional(),
});

export type LeaveBalancesQuery = z.infer<
  typeof leaveBalancesQuerySchema
>;
