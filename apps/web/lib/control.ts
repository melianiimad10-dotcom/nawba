import type { Branch, PresenceEvent, PresenceRow, PresenceTimeline } from '@nawba/shared';
import {
  buildCoverage,
  buildLanes,
  summarize,
  type Figures,
} from '@/app/(app)/dashboard/presence/model';
import { apiFetch } from './api';

/** Everything the control room shows, read at one moment. */
export interface ControlSnapshot {
  day: PresenceTimeline;
  branches: Branch[];
}

/** Read the day with the caller's own rights. Any failure is thrown. */
export async function loadControl(token: string | undefined): Promise<ControlSnapshot> {
  const [day, branches] = await Promise.all([
    apiFetch<PresenceTimeline>('/api/attendance/presence', {}, token),
    apiFetch<Branch[]>('/api/branches', {}, token),
  ]);
  return { day, branches };
}

/** Same figures as the dashboard timeline, for any part of the staff. */
export function countPresence(day: PresenceTimeline, rows: PresenceRow[]): Figures {
  const now = Date.parse(day.readAt);
  const lanes = buildLanes(rows, now);
  return summarize(lanes, buildCoverage(lanes), day.date, now);
}

/** Staffing of a branch: `idle` when nobody is expected at this hour. */
export function coverageTone({ onSite, expected }: Pick<Figures, 'onSite' | 'expected'>) {
  if (expected === 0) return 'idle' as const;
  const ratio = onSite / expected;
  if (ratio >= 0.8) return 'good' as const;
  return ratio >= 0.5 ? ('warn' as const) : ('bad' as const);
}

/** A recorded event with the person and branch it concerns. */
export interface FeedEvent extends PresenceEvent {
  row: PresenceRow;
}

/** Events of the day, newest first. */
export function listEvents({ dayStart, rows }: PresenceTimeline): FeedEvent[] {
  const from = Date.parse(dayStart);
  return rows
    .flatMap((row) => row.events.map((event) => ({ ...event, row })))
    .filter(({ occurredAt }) => Date.parse(occurredAt) >= from)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}
