import { z } from 'zod';
import { uuidSchema } from './common';

export const roleNameSchema = z.enum([
  'super_admin',
  'company_admin',
  'branch_manager',
  'hr_manager',
  'accountant',
  'employee',
]);

export type RoleName = z.infer<typeof roleNameSchema>;

export const createRoleSchema = z.object({
  organizationId: uuidSchema.optional(),
  name: roleNameSchema,
  description: z.string().max(255).optional(),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
