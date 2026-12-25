import { deviceAlerts } from './device-rules';
import {
  refusedAlerts,
  sameMinuteAlerts,
  sequenceAlerts,
  travelAlerts,
} from './person-rules';
import { byTime, groupBy, localClock } from './support';
import { typedAlerts } from './typed-rules';
import type { AlertInput, FoundAlert } from './types';

export * from './limits';
export type {
  AlertFacts,
  AlertInput,
  AlertPlace,
  AlertPunch,
  AlertRefusal,
  FoundAlert,
} from './types';
export { localClock } from './support';

/**
 * Applies every rule. The result depends on the records only: the caller loads
 * whole months, plus two days on each side, and keeps what it displays.
 */
export function findAlerts(input: AlertInput): FoundAlert[] {
  const clock = localClock(input.timezone);
  const punches = [...input.punches].sort(byTime);
  const refusals = groupBy([...input.refusals].sort(byTime), (r) => r.employeeId);
  const alerts = [...deviceAlerts(punches, clock), ...typedAlerts(punches, clock)];
  const own = groupBy(punches, (p) => p.employeeId);
  for (const id of new Set([...own.keys(), ...refusals.keys()])) {
    const mine = own.get(id) ?? [];
    const refused = refusals.get(id) ?? [];
    alerts.push(
      ...travelAlerts(mine, refused, input.places, clock),
      ...sequenceAlerts(mine, clock),
      ...sameMinuteAlerts(mine, clock),
      ...refusedAlerts(refused, clock),
    );
  }
  return alerts;
}
