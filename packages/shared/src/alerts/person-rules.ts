import { ALERT_LIMITS } from './limits';
import { byTime, distanceKm, distinct, found, groupBy, HOUR, MINUTE } from './support';
import type { AlertInput, AlertPunch, AlertRefusal, FoundAlert } from './types';

type Clock = (at: number) => string;
const IN_OUT = new Set(['check_in', 'check_out']);
/** What must come just before each closing action. */
const OPENS: Record<string, string> = { break_end: 'break_start', return: 'temporary_exit' };

interface Sighting {
  id: string;
  at: number;
  branchId: string;
  punch?: AlertPunch;
  refusal?: AlertRefusal;
}

/**
 * Where a person was seen. A typed punch carries the usual branch, not a place,
 * so it is left out. A code refused as another branch's was read over there.
 */
function sightings(punches: AlertPunch[], refusals: AlertRefusal[]): Sighting[] {
  return [
    ...punches
      .filter((p) => p.source !== 'manual')
      .map((punch) => ({ id: punch.id, at: punch.at, branchId: punch.branchId, punch })),
    ...refusals.flatMap((refusal) =>
      refusal.result === 'wrong_branch' && refusal.branchId
        ? [{ id: refusal.id, at: refusal.at, branchId: refusal.branchId, refusal }]
        : [],
    ),
  ].sort(byTime);
}

/** The same person in two branches, too close in time. One question per day. */
export function travelAlerts(
  punches: AlertPunch[],
  refusals: AlertRefusal[],
  places: AlertInput['places'],
  clock: Clock,
): FoundAlert[] {
  const seen = sightings(punches, refusals);
  const trips = seen.slice(1).flatMap((to, index) => {
    const from = seen[index];
    if (from.branchId === to.branchId) return [];
    const km = distanceKm(places.get(from.branchId), places.get(to.branchId));
    if (km === null || km < ALERT_LIMITS.travelMinKm) return [];
    const hours = (to.at - from.at) / HOUR;
    return km > hours * ALERT_LIMITS.travelKmPerHour ? [{ from, to, km }] : [];
  });
  return [...groupBy(trips, ({ from }) => clock(from.at).slice(0, 10)).values()].map((day) => {
    const worst = day.reduce((a, b) => (b.to.at - b.from.at < a.to.at - a.from.at ? b : a));
    const ends = distinct(day.flatMap(({ from, to }) => [from, to]));
    return found(
      'two_branches',
      ends.map(({ id }) => id).sort(),
      {
        km: Math.round(worst.km),
        minutes: Math.floor((worst.to.at - worst.from.at) / MINUTE),
      },
      {
        punches: ends.flatMap(({ punch }) => punch ?? []),
        refusals: ends.flatMap(({ refusal }) => refusal ?? []),
        branchIds: distinct(ends.map(({ branchId }) => branchId)),
      },
    );
  });
}

/** The record that makes this punch impossible, itself when nothing precedes it. */
function impossibleAfter(punch: AlertPunch, before: AlertPunch[]): AlertPunch | null {
  const recent = before.filter(
    (p) => punch.at - p.at <= ALERT_LIMITS.presenceSearchHours * HOUR,
  );
  const last = (types: Set<string>) => recent.filter((p) => types.has(p.type)).pop();
  const entry = last(IN_OUT);
  if (punch.type === 'check_in') {
    const close = entry && punch.at - entry.at < ALERT_LIMITS.repeatHours * HOUR;
    return close && entry.type === 'check_in' ? entry : null;
  }
  if (entry?.type !== 'check_in') return entry ?? punch;
  const opening = OPENS[punch.type];
  if (!opening) return null;
  const previous = last(new Set([opening, punch.type, ...IN_OUT]));
  return previous?.type === opening ? null : (previous ?? punch);
}

/** Orders that cannot happen, grouped by day, and presences that never end. */
export function sequenceAlerts(punches: AlertPunch[], clock: Clock): FoundAlert[] {
  const alerts: FoundAlert[] = [];
  const wrong: { punch: AlertPunch; cause: AlertPunch }[] = [];
  let start = 0;
  punches.forEach((punch, index) => {
    const oldest = punch.at - ALERT_LIMITS.presenceSearchHours * HOUR;
    while (punches[start].at < oldest) start += 1;
    const before = punches.slice(start, index);
    const cause = impossibleAfter(punch, before);
    if (cause) {
      wrong.push({ punch, cause });
      return;
    }
    if (punch.type !== 'check_out') return;
    const entry = before.filter((p) => IN_OUT.has(p.type)).pop();
    if (!entry || punch.at - entry.at <= ALERT_LIMITS.longPresenceHours * HOUR) return;
    const hours = Math.floor((punch.at - entry.at) / HOUR);
    alerts.push(
      found('long_presence', [entry.id, punch.id], { hours }, { punches: [entry, punch] }),
    );
  });
  for (const day of groupBy(wrong, ({ punch }) => clock(punch.at).slice(0, 10)).values()) {
    const records = distinct(day.flatMap(({ punch, cause }) => [cause, punch])).sort(byTime);
    const ids = day.map(({ punch }) => punch.id).sort();
    alerts.push(found('impossible_order', ids, { count: day.length }, { punches: records }));
  }
  return alerts;
}

/** The same entry and exit minutes, day after day. Typed punches are not counted. */
export function sameMinuteAlerts(punches: AlertPunch[], clock: Clock): FoundAlert[] {
  const ends = punches.filter((p) => p.source !== 'manual' && IN_OUT.has(p.type));
  const presences = ends.slice(1).flatMap((exit, index) => {
    const entry = ends[index];
    const pair = entry.type === 'check_in' && exit.type === 'check_out';
    if (!pair || exit.at - entry.at > ALERT_LIMITS.presenceSearchHours * HOUR) return [];
    const [day, from] = clock(entry.at).split(' ');
    return [{ month: day.slice(0, 7), entry, exit, from, to: clock(exit.at).slice(11) }];
  });
  return [...groupBy(presences, ({ month }) => month)].flatMap(([month, all]) => {
    const [most] = [...groupBy(all, ({ from, to }) => `${from}-${to}`).values()].sort(
      (a, b) => b.length - a.length,
    );
    if (most.length < ALERT_LIMITS.sameMinuteDays) return [];
    const { entry, from, to } = most[0];
    return [
      found(
        'same_minute',
        [entry.employeeId, month],
        { days: most.length, entry: from, exit: to },
        { punches: most.flatMap((presence) => [presence.entry, presence.exit]) },
      ),
    ];
  });
}

/** Many refused scans in one day. */
export function refusedAlerts(refusals: AlertRefusal[], clock: Clock): FoundAlert[] {
  return [...groupBy(refusals, ({ at }) => clock(at).slice(0, 10))].flatMap(([day, all]) =>
    all.length < ALERT_LIMITS.refusedScans
      ? []
      : [
          found(
            'refused_scans',
            [all[0].employeeId, day],
            { count: all.length, from: all[0].at, to: all[all.length - 1].at },
            { refusals: all, branchIds: [all[0].homeBranchId] },
          ),
        ],
  );
}
