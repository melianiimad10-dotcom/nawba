import { z } from 'zod';
import { emailSchema, paginationSchema, uuidSchema } from './common';
import { roleNameSchema } from './role';

/**
 * Sign-in accepts existing credentials under the older length floor.
 * Use passwordSchema when issuing or changing credentials.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(128),
  /** Six digits from the authenticator, or a recovery code. */
  code: z.string().trim().min(6).max(16).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Shared minimum for newly chosen passwords across creation, reset
 * and authenticated changes. Keep existing login compatibility separate.
 */
export const passwordSchema = z.string().min(12).max(128);

/**
 * A login account can exist independently of an employee record.
 * The service must verify any optional links within the target tenant.
 */
export const createUserSchema = z.object({
  organizationId: uuidSchema.optional(),
  branchId: uuidSchema.optional(),
  employeeId: uuidSchema.optional(),
  email: emailSchema,
  password: passwordSchema.optional(),
  fullName: z.string().min(2).max(160),
  roleNames: z.array(roleNameSchema).min(1),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

/**
 * Omitting a link leaves it unchanged. Explicit null clears that link.
 * Do not introduce defaults that turn a partial edit into a reassignment.
 */
export const updateUserSchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  branchId: uuidSchema.nullable().optional(),
  employeeId: uuidSchema.nullable().optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const listUsersQuerySchema = paginationSchema.extend({
  organizationId: uuidSchema.optional(),
  branchId: uuidSchema.optional(),
  status: z.enum(['active', 'inactive']).optional(),
  search: z.string().trim().max(160).optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

/**
 * Role replacement supplies the entire intended membership. At least
 * one role is required because the session guard rejects empty membership.
 */
export const updateUserRolesSchema = z.object({
  roleNames: z.array(roleNameSchema).min(1),
});

export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const confirmPasswordResetSchema = z.object({
  token: z.string().min(32).max(256),
  newPassword: passwordSchema,
});

export type ConfirmPasswordResetInput = z.infer<
  typeof confirmPasswordResetSchema
>;
