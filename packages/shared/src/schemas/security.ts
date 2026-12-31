import { z } from 'zod';

/** Machine-readable reasons of a refused sign-in, sent as the error message. */
export const MFA_REQUIRED = 'mfa_required';
export const MFA_INVALID = 'mfa_invalid';

export const mfaSetupSchema = z.object({
  password: z.string().min(8).max(128),
});
export const mfaEnableSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/),
});
export const mfaDisableSchema = z.object({
  password: z.string().min(8).max(128),
  code: z.string().trim().min(6).max(16),
});

export type MfaSetupInput = z.infer<typeof mfaSetupSchema>;
export type MfaEnableInput = z.infer<typeof mfaEnableSchema>;
export type MfaDisableInput = z.infer<typeof mfaDisableSchema>;

export interface MfaSetupDto {
  secret: string;
  otpauthUrl: string;
}

export interface DeviceSessionDto {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface AccountSecurityDto {
  mfaEnabledAt: string | null;
  recoveryCodesLeft: number;
  sessions: DeviceSessionDto[];
}
