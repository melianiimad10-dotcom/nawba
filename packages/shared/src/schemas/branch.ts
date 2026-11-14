import { z } from 'zod';
import { uuidSchema } from './common';

export const createBranchSchema = z.object({
  organizationId: uuidSchema,
  name: z.string().min(2).max(120),
  address: z.string().max(255).optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const updateBranchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  address: z.string().max(255).nullable().optional(),
});

export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

export const listBranchesQuerySchema = z.object({
  organizationId: uuidSchema.optional(),
});

export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;

export const branchSchema = createBranchSchema.extend({
  id: uuidSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Branch = z.infer<typeof branchSchema>;
