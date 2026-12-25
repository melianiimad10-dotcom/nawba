import { z } from 'zod';

const treeSize = z.coerce.number().int().min(0).max(2 ** 31 - 1);

/** State of the first `size` entries. */
export const witnessRootQuerySchema = z.object({ size: treeSize });
export type WitnessRootQuery = z.infer<typeof witnessRootQuerySchema>;

/** Two sizes of the register, the smaller one first. */
export const witnessConsistencyQuerySchema = z
  .object({ from: treeSize, to: treeSize })
  .refine(({ from, to }) => from <= to, { path: ['from'] });
export type WitnessConsistencyQuery = z.infer<
  typeof witnessConsistencyQuerySchema
>;

/** One of the caller's own entries; the latest one when `seq` is absent. */
export const witnessInclusionQuerySchema = z.object({
  seq: treeSize.optional(),
  size: treeSize.optional(),
});
export type WitnessInclusionQuery = z.infer<typeof witnessInclusionQuerySchema>;

/** What a phone tells the company: the state it holds, and nothing else. */
export const witnessReportSchema = z
  .object({
    size: z.number().int().min(0).max(2 ** 31 - 1),
    root: z.string().regex(/^[0-9a-f]{64}$/),
    conflict: z.boolean(),
  })
  .strict();
export type WitnessReport = z.infer<typeof witnessReportSchema>;

/** Colleagues counted without any name. */
export interface WitnessStatus {
  /** Other accounts whose phone checked the register in the last days. */
  colleagues: number;
  days: number;
  /** Administrators only; null for everyone else. */
  conflicts: { phones: number; lastAt: string | null } | null;
}
