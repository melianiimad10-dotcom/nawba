import { z } from 'zod';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const qrCodeStatusSchema = z.enum(['active', 'disabled']);

export const qrScanActionSchema = z.enum(['check_in', 'check_out']);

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

export const qrScanSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  clientRequestId: z.string().trim().min(8).max(64).optional(),
});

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
