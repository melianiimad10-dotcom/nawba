import type { AttendanceEventType } from '@prisma/client';
import type { WorkedSpan } from '@nawba/shared';
import { todayInTimeZone, weekdayInTimeZone } from '../attendance/attendance.time';

const MINUTE_MS = 60_000;
/** A departure further away than this belongs to another day. */
const LONGEST_SPAN_MS = 16 * 60 * MINUTE_MS;

export interface Punch {
  type: AttendanceEventType;
  occurredAt: Date;
}

function localMinute(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return read('hour') * 60 + read('minute');
}

/**
 * Pairs each arrival with the departure that follows. An arrival without a
 * departure is not counted, because its length is unknown.
 */
export function workedSpans(punches: readonly Punch[], timeZone: string): WorkedSpan[] {
  const spans: WorkedSpan[] = [];
  let arrival: Date | null = null;
  for (const { type, occurredAt } of punches) {
    if (type === 'check_in') {
      arrival = occurredAt;
    } else if (type === 'check_out' && arrival) {
      const length = occurredAt.getTime() - arrival.getTime();
      if (length > 0 && length <= LONGEST_SPAN_MS) {
        const date = todayInTimeZone(timeZone, arrival);
        const startMinute = localMinute(arrival, timeZone);
        spans.push({
          date,
          weekday: weekdayInTimeZone(date, timeZone),
          startMinute,
          endMinute: startMinute + Math.round(length / MINUTE_MS),
        });
      }
      arrival = null;
    }
  }
  return spans;
}
