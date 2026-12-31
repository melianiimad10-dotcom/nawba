import type { AlertRule } from './limits';
import type { AlertFacts, AlertPlace, AlertPunch, AlertRefusal, FoundAlert } from './types';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const EARTH_RADIUS_KM = 6371;

/** Local "YYYY-MM-DD HH:MM". The offset is looked up once per quarter hour. */
export function localClock(timeZone: string): (at: number) => string {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const offsets = new Map<number, number>();
  const offsetAt = (at: number) => {
    const quarter = Math.floor(at / (15 * MINUTE)) * 15 * MINUTE;
    let offset = offsets.get(quarter);
    if (offset === undefined) {
      const part = Object.fromEntries(
        format.formatToParts(quarter).map(({ type, value }) => [type, value]),
      );
      const { year, month, day, hour, minute } = part;
      offset = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:00Z`) - quarter;
      offsets.set(quarter, offset);
    }
    return offset;
  };
  return (at) => new Date(at + offsetAt(at)).toISOString().slice(0, 16).replace('T', ' ');
}

/** Keeps the order of the list inside each group. */
export function groupBy<T>(items: T[], key: (item: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    if (name === null) continue;
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

export const distinct = <T>(items: T[]): T[] => [...new Set(items)];
export const byTime = (a: { at: number; id: string }, b: { at: number; id: string }) =>
  a.at - b.at || a.id.localeCompare(b.id);

/** Straight line between two positions, or null when one is unknown. */
export function distanceKm(a?: AlertPlace, b?: AlertPlace): number | null {
  if (a?.latitude == null || a.longitude == null) return null;
  if (b?.latitude == null || b.longitude == null) return null;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Completes an alert with what follows from its records. */
export function found(
  rule: AlertRule,
  identity: string[],
  facts: AlertFacts,
  records: { punches?: AlertPunch[]; refusals?: AlertRefusal[]; branchIds?: string[] },
): FoundAlert {
  const punches = records.punches ?? [];
  const refusals = records.refusals ?? [];
  return {
    identity: [rule, ...identity].join('|'),
    rule,
    facts,
    people: distinct([...punches, ...refusals].map(({ employeeId }) => employeeId)).sort(),
    branchIds: distinct(records.branchIds ?? punches.map(({ branchId }) => branchId)),
    punches,
    refusals,
  };
}
