import { z } from 'zod';
import {
  attendanceDashboardQuerySchema,
  attendanceDateSchema,
  type AttendanceEventType,
  type AttendanceSource,
  type AttendanceStatus,
} from './attendance';

function isCalendarDay(value: string): boolean {
  const day = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** Same filters as the dashboard, but a day that does not exist is refused. */
export const presenceQuerySchema = attendanceDashboardQuerySchema.extend({
  date: attendanceDateSchema.refine(isCalendarDay, 'Unknown day').optional(),
});
export type PresenceQuery = z.infer<typeof presenceQuerySchema>;

/** One recorded punch, exactly as stored. `rfid` is an NFC tag. */
export interface PresenceEvent {
  id: string;
  type: AttendanceEventType;
  source: AttendanceSource;
  occurredAt: string;
}

/** A planned shift with the figures the attendance calculator gives for it. */
export interface PresenceShift {
  /** Calendar day on which the shift starts. */
  date: string;
  start: string;
  end: string;
  graceMinutes: number;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  status: AttendanceStatus;
}

export interface PresenceRow {
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string;
  branchName: string;
  /** Approved leave covering the requested day. */
  onLeave: boolean;
  /** Oldest first. The previous day's shift is present when it runs into this one. */
  shifts: PresenceShift[];
  /** Oldest first. */
  events: PresenceEvent[];
}

/** One day of planned and recorded presence, within the caller's scope. */
export interface PresenceTimeline {
  date: string;
  timezone: string;
  /** Local midnights as instants, so the day may last 23 or 25 hours. */
  dayStart: string;
  dayEnd: string;
  /** Server clock when the data was read. */
  readAt: string;
  /** True when the scope holds more people or events than one answer carries. */
  truncated: boolean;
  rows: PresenceRow[];
}
