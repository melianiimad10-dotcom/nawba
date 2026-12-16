import { ROLE_NAMES } from '../role-names';
import { z } from 'zod';
import { uuidSchema } from './common';

export const roleNameSchema = z.enum(ROLE_NAMES);

export type RoleName = z.infer<typeof roleNameSchema>;

export const createRoleSchema = z.object({
  organizationId: uuidSchema.optional(),
  name: roleNameSchema,
  description: z.string().max(255).optional(),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
