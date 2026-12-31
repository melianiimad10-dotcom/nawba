import { ALERT_LIMITS } from './limits';
import { distinct, found, groupBy, MINUTE } from './support';
import type { AlertPunch, FoundAlert } from './types';

const people = (punches: AlertPunch[]) => distinct(punches.map((p) => p.employeeId));

/** Groups of punches from one device, by several people, a few minutes apart. */
function burstsOf(punches: AlertPunch[]): AlertPunch[][] {
  const bursts: AlertPunch[][] = [];
  let start = 0;
  while (start < punches.length) {
    const limit = punches[start].at + ALERT_LIMITS.burstMinutes * MINUTE;
    let end = start;
    while (end < punches.length && punches[end].at <= limit) end += 1;
    const group = punches.slice(start, end);
    if (people(group).length >= ALERT_LIMITS.burstPeople) {
      bursts.push(group);
      start = end;
    } else {
      start += 1;
    }
  }
  return bursts;
}

/** People who used the device on enough different days, with the smallest count. */
function regularsOf(punches: AlertPunch[], clock: (at: number) => string) {
  const days = [...groupBy(punches, (p) => p.employeeId)]
    .map(([id, own]) => ({ id, days: distinct(own.map((p) => clock(p.at).slice(0, 10))).length }))
    .filter((person) => person.days >= ALERT_LIMITS.regularDays);
  return { ids: days.map(({ id }) => id), days: Math.min(...days.map((d) => d.days)) };
}

/** One question per device and month, however often it happened. */
export function deviceAlerts(
  punches: AlertPunch[],
  clock: (at: number) => string,
): FoundAlert[] {
  const alerts: FoundAlert[] = [];
  const groups = groupBy(punches, (p) => p.device && `${p.device}|${clock(p.at).slice(0, 7)}`);
  for (const [device, used] of groups) {
    if (people(used).length < ALERT_LIMITS.regularPeople) continue;
    const bursts = burstsOf(used);
    let burst: FoundAlert | undefined;
    if (bursts.length > 0) {
      const largest = bursts.reduce((a, b) => (people(b).length > people(a).length ? b : a));
      const facts = {
        people: people(largest).length,
        from: largest[0].at,
        to: largest[largest.length - 1].at,
        times: bursts.length,
      };
      burst = found('device_burst', [device], facts, { punches: bursts.flat() });
      alerts.push(burst);
    }
    const regulars = regularsOf(used, clock);
    if (regulars.ids.length < ALERT_LIMITS.regularPeople) continue;
    const regular = found(
      'device_regular',
      [device],
      { people: regulars.ids.length, days: regulars.days },
      { punches: used.filter((p) => regulars.ids.includes(p.employeeId)) },
    );
    if (burst && regulars.ids.every((id) => burst.people.includes(id))) {
      regular.coveredBy = burst.identity;
    }
    alerts.push(regular);
  }
  return alerts;
}
