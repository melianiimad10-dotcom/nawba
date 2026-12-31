import { ALERT_LIMITS } from './limits';
import { distinct, found, groupBy } from './support';
import type { AlertPunch, FoundAlert } from './types';

/** Punches typed by hand: one question per manager, branch and month. */
export function typedAlerts(
  punches: AlertPunch[],
  clock: (at: number) => string,
): FoundAlert[] {
  const day = (punch: AlertPunch) => clock(punch.at).slice(0, 10);
  const groups = groupBy(
    punches.filter((p) => p.source === 'manual'),
    (p) => p.typedBy && [p.typedBy, p.branchId, day(p).slice(0, 7)].join('|'),
  );
  return [...groups].flatMap(([group, typed]) => {
    const alerts: FoundAlert[] = [];
    const own = typed.filter((p) => p.employeeId === p.typedByEmployee);
    if (own.length >= ALERT_LIMITS.typedOwnPunches) {
      alerts.push(found('typed_own', [group], { count: own.length }, { punches: own }));
    }
    const others = typed.filter((p) => p.employeeId !== p.typedByEmployee);
    const often = [...groupBy(others, (p) => p.employeeId).values()]
      .map((list) => ({ list, days: distinct(list.map(day)).length }))
      .filter(({ days }) => days >= ALERT_LIMITS.typedDays);
    if (often.length > 0) {
      const list = often.flatMap((person) => person.list);
      const facts = {
        people: often.length,
        count: list.length,
        days: Math.max(...often.map(({ days }) => days)),
      };
      alerts.push(found('typed_many', [group], facts, { punches: list }));
    }
    return alerts;
  });
}
