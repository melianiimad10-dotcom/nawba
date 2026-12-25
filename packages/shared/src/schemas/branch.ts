import { z } from 'zod';
import { uuidSchema } from './common';

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
/** A position needs both numbers, or neither. */
const hasWholePosition = (branch: {
  latitude?: number | null;
  longitude?: number | null;
}) => (branch.latitude == null) === (branch.longitude == null);

const branchFields = z.object({
  organizationId: uuidSchema,
  name: z.string().min(2).max(120),
  address: z.string().max(255).optional(),
  latitude: latitude.nullable().optional(),
  longitude: longitude.nullable().optional(),
});

export const createBranchSchema = branchFields.refine(hasWholePosition, {
  path: ['longitude'],
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const updateBranchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  address: z.string().max(255).nullable().optional(),
  latitude: latitude.nullable().optional(),
  longitude: longitude.nullable().optional(),
}).refine(hasWholePosition, { path: ['longitude'] });

export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

export const listBranchesQuerySchema = z.object({
  organizationId: uuidSchema.optional(),
});

export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;

export const branchSchema = branchFields.extend({
  id: uuidSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Branch = z.infer<typeof branchSchema>;
