import {
  zonedDateTimeToUtc,
  type AttendanceEventType,
  type CreateCorrectionInput,
} from '@nawba/shared';

export interface CorrectionDraft {
  type: AttendanceEventType;
  /** Day and time as read on the clock at work. */
  date: string;
  time: string;
  reason: string;
}

/** The clock at work decides the instant, wherever the phone is. */
export function correctionPayload(draft: CorrectionDraft, timezone: string): CreateCorrectionInput {
  const [hours, minutes] = draft.time.split(':').map(Number);
  return {
    type: draft.type,
    occurredAt: zonedDateTimeToUtc(draft.date, hours * 60 + minutes, timezone).toISOString(),
    reason: draft.reason.trim(),
  };
}
