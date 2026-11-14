import { z } from 'zod';
import { uuidSchema } from './common';

export const createDepartmentSchema = z.object({
  organizationId: uuidSchema,
  branchId: uuidSchema,
  name: z.string().min(2).max(120),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;

export const updateDepartmentSchema = z.object({
  name: z.string().min(2).max(120).optional(),
});

export type UpdateDepartmentInput = z.infer<
  typeof updateDepartmentSchema
>;

export const departmentSchema = createDepartmentSchema.extend({
  id: uuidSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Department = z.infer<typeof departmentSchema>;
