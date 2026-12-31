import { z } from 'zod';
import type { AlertFacts, AlertRule, AlertSeverity } from '../alerts';
import { attendanceDateSchema } from './attendance';
import { uuidSchema } from './common';

export const ALERT_MAX_DAYS = 31;
export const ALERT_NOTE_MAX = 300;
/** Carries the browser's random mark from the web server to the API. */
export const PUNCH_DEVICE_HEADER = 'x-nawba-device';
export const PUNCH_DEVICE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const DAY = 86_400_000;
/** The pattern alone would accept 31 February. */
const realDate = attendanceDateSchema.refine((date) => {
  const at = Date.parse(date);
  return !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === date;
}, 'Unknown date');
const period = { from: realDate, to: realDate };
const atMostAMonth = ({ from, to }: { from: string; to: string }) =>
  to >= from && Date.parse(to) - Date.parse(from) < ALERT_MAX_DAYS * DAY;
const PERIOD_MESSAGE = { message: 'The period lasts 1 to 31 days', path: ['to'] };

export const alertPeriodSchema = z.object(period).refine(atMostAMonth, PERIOD_MESSAGE);
export type AlertPeriod = z.infer<typeof alertPeriodSchema>;

export const alertsQuerySchema = z
  .object({ ...period, branchId: uuidSchema.optional() })
  .refine(atMostAMonth, PERIOD_MESSAGE);
export type AlertsQuery = z.infer<typeof alertsQuerySchema>;

export const reviewAlertSchema = z
  .object({
    ...period,
    key: z.string().regex(/^[0-9a-f]{64}$/),
    verdict: z.enum(['explained', 'confirmed']),
    note: z.string().trim().min(3).max(ALERT_NOTE_MAX),
  })
  .refine(atMostAMonth, PERIOD_MESSAGE);
export type ReviewAlertInput = z.infer<typeof reviewAlertSchema>;
export type AlertVerdictName = ReviewAlertInput['verdict'];

export interface AlertRecordDto {
  id: string;
  kind: 'punch' | 'refused';
  /** Attendance type, or the reason of the refusal. */
  what: string;
  source: string | null;
  at: string;
  /** Null in the employee view. */
  personName: string | null;
  branchName: string | null;
  typed: boolean;
  typedByName: string | null;
}

export interface AlertReviewDto {
  verdict: AlertVerdictName;
  note: string;
  at: string;
  /** Null in the employee view. */
  byName: string | null;
  /** Records added to the alert after this conclusion. */
  newRecords: number;
}

interface AlertBaseDto {
  key: string;
  rule: AlertRule;
  severity: AlertSeverity;
  facts: AlertFacts;
  /** Most recent record, for sorting and display. */
  lastAt: string;
  records: AlertRecordDto[];
  /** The list above is shortened when this is larger. */
  recordCount: number;
  review: AlertReviewDto | null;
}

export interface AlertDto extends AlertBaseDto {
  people: string[];
  /** Why the caller may not conclude, if so. */
  blocked: 'about_you' | 'typed_by_you' | null;
}

/** What the person concerned reads: colleagues are counted, never named. */
export interface MyAlertDto extends AlertBaseDto {
  others: number;
}

export interface AlertsDto<T = AlertDto> {
  from: string;
  to: string;
  timezone: string;
  alerts: T[];
  /** The list above is shortened when this is larger. */
  total: number;
}
