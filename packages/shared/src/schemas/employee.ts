import { z } from 'zod';
import { emailSchema, uuidSchema } from './common';

export const employmentTypeSchema = z.enum([
  'full_time',
  'part_time',
  'contract',
  'intern',
]);

/**
 * Keep employeeNumber textual to preserve leading zeros used by HR.
 * The internal UUID is separate from this business identifier.
 */
export const createEmployeeSchema = z.object({
  organizationId: uuidSchema,
  branchId: uuidSchema,
  departmentId: uuidSchema.optional(),
  employeeNumber: z.string().min(1).max(40),
  fullName: z.string().min(2).max(160),
  email: emailSchema.optional(),
  phone: z.string().max(30).optional(),
  jobTitle: z.string().max(120).optional(),
  employmentType: employmentTypeSchema.default('full_time'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

/**
 * Employment state is distinct from login state. Personnel records can
 * remain in reports even after a linked account stops signing in.
 */
export const employeeStatusSchema = z.enum([
  'active',
  'suspended',
  'terminated',
]);

/**
 * Optional nullable contact fields allow explicit removal. Send only
 * changed fields so untouched values survive the update.
 */
export const updateEmployeeSchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  email: emailSchema.nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  jobTitle: z.string().max(120).nullable().optional(),
  employmentType: employmentTypeSchema.optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
    .optional(),
});

export type UpdateEmployeeInput = z.infer<
  typeof updateEmployeeSchema
>;

export const transferEmployeeSchema = z.object({
  branchId: uuidSchema,
  departmentId: uuidSchema.nullable().optional(),
});

export type TransferEmployeeInput = z.infer<
  typeof transferEmployeeSchema
>;

export const setEmployeeStatusSchema = z.object({
  status: employeeStatusSchema,
  reason: z.string().max(500).optional(),
});

export type SetEmployeeStatusInput = z.infer<
  typeof setEmployeeStatusSchema
>;

export const listEmployeesQuerySchema = z.object({
  branchId: uuidSchema.optional(),
  departmentId: uuidSchema.optional(),
  status: z.string().trim().max(32).optional(),
  search: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;

export const employeeSchema = createEmployeeSchema.extend({
  id: uuidSchema,
  status: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Employee = z.infer<typeof employeeSchema>;
