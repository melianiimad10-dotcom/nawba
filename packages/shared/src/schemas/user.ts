import { z } from 'zod';
import { emailSchema, paginationSchema, uuidSchema } from './common';
import { roleNameSchema } from './role';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const passwordSchema = z.string().min(12).max(128);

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
