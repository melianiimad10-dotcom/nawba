import type {
  AttendanceDashboard,
  AttendanceRow,
  PresenceRow,
  PresenceTimeline,
  RollCallDto,
  RollCallState,
} from '@nawba/shared';

export interface TodayPerson {
  id: string;
  name: string;
  arrivedAt: string | null;
}

export interface TodayFacts {
  /** In the building now, or everyone who came once the day is over. */
  here: number;
  expected: number;
  /** Came, then left: always 0 for a past day. */
  out: number;
  waiting: number;
  missing: TodayPerson[];
  late: TodayPerson[];
}

export interface ApprovalCounts {
  /** null: the list could not be read, which is not the same as empty. */
  corrections: number | null;
  leave: number | null;
  overtime: number | null;
}

type StatedPerson = TodayPerson & { state: RollCallState };

/** Total of the lists that were read, and whether one is missing. */
export function sumApprovals(counts: ApprovalCounts): { total: number; partial: boolean } {
  const values = Object.values(counts) as Array<number | null>;
  return {
    total: values.reduce<number>((sum, value) => sum + (value ?? 0), 0),
    partial: values.includes(null),
  };
}

/** Last movement recorded by the timeline, or the exit kept by the day's row. */
function isOut(row: AttendanceRow | undefined, presence: PresenceRow | undefined): boolean {
  const last = presence?.events.at(-1);
  if (last) return last.type === 'check_out' || last.type === 'temporary_exit';
  return Boolean(row?.checkOutAt);
}

/** Before the start of the shift nobody is missing: the rule of the roll call. */
function isDueLater(presence: PresenceRow | undefined, date: string, readAt: number): boolean {
  const shift = presence?.shifts.find((item) => item.date === date);
  return Boolean(shift && Date.parse(shift.start) > readAt);
}

/** One person as the roll call would describe them, from the dashboard's row. */
function personFromRow(
  row: AttendanceRow,
  presence: PresenceRow | undefined,
  date: string,
  readAt: number,
): StatedPerson {
  const person = { id: row.employeeId, name: row.employeeName, arrivedAt: row.checkInAt };
  if (row.checkInAt) return { ...person, state: row.lateMinutes > 0 ? 'late' : 'present' };
  if (row.status === 'on_leave' || row.status === 'off') {
    const arrival = presence?.events.find(({ type }) => type === 'check_in');
    return { ...person, state: row.status, arrivedAt: arrival?.occurredAt ?? null };
  }
  const later = row.status === 'scheduled' || isDueLater(presence, date, readAt);
  return { ...person, state: later ? 'waiting' : 'missing' };
}

/**
 * The four answers. The roll call decides who is missing; when it does not
 * answer, the figures of the dashboard and its timeline are enough.
 */
export function todayFacts(
  dashboard: AttendanceDashboard,
  presence: PresenceTimeline | null,
  rollCall: RollCallDto | null,
  isToday: boolean,
): TodayFacts {
  const rows = new Map(dashboard.rows.map((row) => [row.employeeId, row]));
  const moves = new Map((presence?.rows ?? []).map((row) => [row.employeeId, row]));
  const readAt = presence ? Date.parse(presence.readAt) : Infinity;
  const people: StatedPerson[] =
    rollCall?.people ??
    dashboard.rows.map((row) =>
      personFromRow(row, moves.get(row.employeeId), dashboard.date, readAt),
    );
  // Someone who came without being expected has an arrival, and is here too.
  const arrived = people.filter(({ arrivedAt }) => arrivedAt !== null);
  const out = isToday
    ? arrived.filter(({ id }) => isOut(rows.get(id), moves.get(id))).length
    : 0;
  const waiting = people.filter(({ state }) => state === 'waiting').length;
  const missing = people.filter(({ state }) => state === 'missing');
  const planned = people.filter(({ state }) => state !== 'off' && state !== 'on_leave');
  return {
    here: arrived.length - out,
    out,
    waiting,
    missing,
    late: people.filter(({ state }) => state === 'late'),
    expected: planned.length,
  };
}
