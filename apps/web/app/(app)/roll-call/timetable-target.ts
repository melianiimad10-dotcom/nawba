import { NO_GROUP, type Timetable, unplannedIn } from './model';

/** Who a timetable change is sent for: one group, the whole place, or nobody. */
export type TimetableAssignment = { departmentId: string } | { departmentId?: never } | null;

export interface TimetableTarget {
  count: number;
  assignment: TimetableAssignment;
}

/**
 * The API cannot aim at people without a group, so that choice gives no
 * assignment rather than silently widening to the whole place.
 */
export function timetableTarget(timetable: Timetable, group: string | null): TimetableTarget {
  const count = unplannedIn(timetable, group);
  if (count <= 0 || group === NO_GROUP) return { count, assignment: null };
  if (group === null) return { count, assignment: {} };
  if (group.trim() === '') return { count, assignment: null };
  return { count, assignment: { departmentId: group } };
}
