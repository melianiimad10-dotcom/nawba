import { z } from 'zod';
import { languageSchema, uuidSchema } from './common';

export const createOrganizationSchema = z.object({
  name: z.string().min(2).max(120),
  timezone: z.string().min(1).max(64).default('Africa/Algiers'),
  language: languageSchema.default('ar'),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const organizationSchema = createOrganizationSchema.extend({
  id: uuidSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Organization = z.infer<typeof organizationSchema>;

/** What an organization already has, to tell its administrator what is left to do. */
export interface OrganizationSetup {
  places: number;
  groups: number;
  /** Active people, and how many of them have a schedule. */
  people: number;
  scheduled: number;
  shifts: number;
  /** Somebody has already checked in, in any way. */
  arrived: boolean;
}
