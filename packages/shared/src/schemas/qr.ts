import { z } from 'zod';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const qrCodeStatusSchema = z.enum(['active', 'disabled']);

export const qrScanActionSchema = z.enum(['check_in', 'check_out']);

/**
 * Business outcomes recorded for scan history. Retain distinct rejection
 * reasons so an operator can distinguish replay from scheduling issues.
 */
export const qrScanResultSchema = z.enum([
  'success',
  'expired',
  'replayed',
  'disabled',
  'wrong_branch',
  'invalid_token',
  'duplicate',
  'invalid_sequence',
  'off_shift',
  'employee_inactive',
]);

/**
 * The kiosk supplies the token and may attach a retry identifier.
 * The server chooses the attendance action. Forward only parsed fields
 * so an extra client-supplied action cannot influence that choice.
 */
export const qrScanSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  clientRequestId: z.string().trim().min(8).max(64).optional(),
});

/**
 * Pagination arrives as text in the URL. Coercion and the upper bound
 * keep the result size predictable before the database query runs.
 */
export const qrScanQuerySchema = z.object({
  branchId: uuidSchema.optional(),
  employeeId: uuidSchema.optional(),
  from: attendanceDateSchema.optional(),
  to: attendanceDateSchema.optional(),
  result: qrScanResultSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type QrCodeStatusInput = z.infer<typeof qrCodeStatusSchema>;
export type QrScanActionInput = z.infer<typeof qrScanActionSchema>;
export type QrScanResultInput = z.infer<typeof qrScanResultSchema>;
export type QrScanInput = z.infer<typeof qrScanSchema>;
export type QrScanQuery = z.infer<typeof qrScanQuerySchema>;

const nfcDigest = z.string().regex(/^[a-f0-9]{64}$/);
export const nfcBranchSchema = z.object({ branchId: uuidSchema, digest: nfcDigest.nullable() }).strict();
export const nfcScanSchema = z.object({ digest: nfcDigest, requestId: uuidSchema }).strict();
export type NfcScan = z.infer<typeof nfcScanSchema>;
export type NfcBranch = z.infer<typeof nfcBranchSchema>;
