import { z } from 'zod';
import type { RotaPlan } from '../rota/plan';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const rotaRequestSchema = z.object({
  branchId: uuidSchema,
  from: attendanceDateSchema,
  weeks: z.coerce.number().int().min(1).max(8),
  needs: z
    .array(
      z.object({
        shiftId: uuidSchema,
        staff: z.coerce.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(10)
    .refine(
      (needs) => new Set(needs.map((need) => need.shiftId)).size === needs.length,
      'Each shift must appear once',
    )
    .refine(
      (needs) => needs.reduce((sum, need) => sum + need.staff, 0) <= 100,
      'Too many places',
    ),
});
export type RotaRequest = z.infer<typeof rotaRequestSchema>;

/** The digest proves that the plan applied is the one that was read. */
export const applyRotaSchema = rotaRequestSchema.extend({
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ApplyRotaInput = z.infer<typeof applyRotaSchema>;

export const fairnessQuerySchema = z.object({ branchId: uuidSchema });
export type FairnessQuery = z.infer<typeof fairnessQuerySchema>;

export interface FairnessRow {
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  nights: number;
  weekendDays: number;
  /** Counted points, plus the team average for days before the arrival. */
  points: number;
  newcomer: boolean;
}

export interface FairnessDto {
  from: string;
  to: string;
  average: number;
  rows: FairnessRow[];
}

/** What an employee sees: their own figures and the team's, without names. */
export interface MyFairnessDto {
  from: string;
  to: string;
  nights: number;
  weekendDays: number;
  points: number;
  average: number;
  lowest: number;
  highest: number;
  people: number;
}

export interface RotaPreviewDto {
  digest: string;
  plan: RotaPlan;
  employees: { id: string; name: string; number: string }[];
  /** People whose shifts already change during the period: left untouched. */
  excluded: { id: string; name: string; number: string }[];

}
