import { z } from 'zod';
import { addRotaDays } from '../rota/plan';
import type { SwapDay, SwapProblem, SwapSide } from '../rota/swap';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const SWAP_MAX_DAYS = 7;
export const SWAP_MAX_DAYS_AHEAD = 90;

/** The pattern alone would accept 31 February. */
const realDate = attendanceDateSchema.refine(
  (date) => !Number.isNaN(Date.parse(date)) && addRotaDays(date, 0) === date,
  'Unknown date',
);
const period = { from: realDate, to: realDate };
const lastsAtMostAWeek = ({ from, to }: { from: string; to: string }) =>
  to >= from && Date.parse(to) - Date.parse(from) < SWAP_MAX_DAYS * 86_400_000;
const PERIOD_MESSAGE = { message: 'The exchange lasts 1 to 7 days', path: ['to'] };

export const swapPeriodSchema = z
  .object(period)
  .refine(lastsAtMostAWeek, PERIOD_MESSAGE);
export type SwapPeriodQuery = z.infer<typeof swapPeriodSchema>;

export const previewSwapSchema = z
  .object({ ...period, colleagueId: uuidSchema })
  .refine(lastsAtMostAWeek, PERIOD_MESSAGE);
export type PreviewSwapInput = z.infer<typeof previewSwapSchema>;

export const createSwapSchema = z
  .object({
    ...period,
    colleagueId: uuidSchema,
    reason: z.string().trim().min(3).max(300),
  })
  .refine(lastsAtMostAWeek, PERIOD_MESSAGE);
export type CreateSwapInput = z.infer<typeof createSwapSchema>;

export const answerSwapSchema = z.object({ answer: z.enum(['accepted', 'declined']) });
export type AnswerSwapInput = z.infer<typeof answerSwapSchema>;

export const decideSwapSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(300).optional(),
});
export type DecideSwapInput = z.infer<typeof decideSwapSchema>;

export type SwapStatus =
  | 'waiting_colleague'
  | 'waiting_manager'
  | 'approved'
  | 'declined'
  | 'rejected'
  | 'cancelled';

/** All an employee learns about a colleague before asking. */
export interface SwapColleagueDto {
  id: string;
  name: string;
  /** Null when the colleague has no shift that day. */
  days: { date: string; shiftName: string | null }[];
}

export interface SwapPreviewDto {
  days: SwapDay[];
  problems: SwapProblem[];
}

export interface SwapDto {
  id: string;
  status: SwapStatus;
  from: string;
  to: string;
  reason: string;
  branchName: string;
  requesterName: string;
  colleagueName: string;
  /** Shifts before the exchange, as they were when it was asked. */
  days: SwapDay[];
  /** Only for a swap still waiting. */
  problems: SwapProblem[];
  /** The caller's own side, or null for a manager who takes no part. */
  mySide: SwapSide | null;
  canAnswer: boolean;
  canCancel: boolean;
  canDecide: boolean;
  decidedByName: string | null;
  decisionNote: string | null;
  createdAt: string;
}
