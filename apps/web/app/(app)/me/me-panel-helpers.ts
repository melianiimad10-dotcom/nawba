import type { AttendanceEventType } from '@nawba/shared';
import type { Messages } from '@/lib/i18n/types';

/** Name of each kind of punch, in the order of a day. */
export const punchLabels = (t: Messages['me']): Record<AttendanceEventType, string> => ({
  check_in: t.checkIn,
  break_start: t.breakStart,
  break_end: t.breakEnd,
  temporary_exit: t.temporaryExit,
  return: t.return,
  check_out: t.checkOut,
});

/** Labels used by the request status badges in the self-service panels. */
export type RequestStatusLabels = {
  pending: string;
  approved: string;
  rejected: string;
  cancelled: string;
};

/** Resolves a request status to its localized badge label. */
export function requestStatusLabel(
  status: string,
  labels: RequestStatusLabels,
): string {
  if (status === 'pending') return labels.pending;
  if (status === 'approved') return labels.approved;
  if (status === 'rejected') return labels.rejected;
  if (status === 'cancelled') return labels.cancelled;
  return status;
}

/** Maps a request status to a badge tone. */
export function requestStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

/** Formats a minute count as hours and minutes for compact stat cards. */
export function formatDuration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${minutes % 60}${common.minuteShort}`;
}
