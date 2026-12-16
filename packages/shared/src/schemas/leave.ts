import { z } from 'zod';
import { uuidSchema } from './common';
import { attendanceDateSchema } from './attendance';
import { requestListQuerySchema } from './correction';

/**
 * Accrual is represented in whole days. Zero remains a valid explicit
 * policy value and must survive application of the default.
 */
export const createLeaveTypeSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  paid: z.boolean().default(true),
  accrualDays: z.coerce.number().int().min(0).max(365).default(30),
});

export type CreateLeaveTypeInput = z.infer<
  typeof createLeaveTypeSchema
>;

/**
 * Both ends are workday labels. Matching dates request a single day,
 * so the ordering check permits equality.
 */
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

export const listLeaveQuerySchema = requestListQuerySchema;

export type ListLeaveQuery = z.infer<typeof listLeaveQuerySchema>;

/**
 * The employee selection supports a delegated lookup. Access checks
 * must still resolve who may see the selected employee’s balance.
 */
export const leaveBalancesQuerySchema = z.object({
  employeeId: uuidSchema.optional(),
});

export type LeaveBalancesQuery = z.infer<
  typeof leaveBalancesQuerySchema
>;
