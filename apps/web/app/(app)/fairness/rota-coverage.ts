import { addRotaDays, type RotaRequest, type RotaPlan } from '@nawba/shared';

/** Every requested place must be visible exactly once, filled or explicitly vacant. */
export function coversRequest(plan: RotaPlan, request: RotaRequest): boolean {
  if (plan.weeks.length !== request.weeks || plan.weeks[0]?.from !== request.from) return false;
  const needs = new Map(request.needs.map(({ shiftId, staff }) => [shiftId, staff]));
  return plan.weeks.every((week, index) => {
    if (week.from !== addRotaDays(request.from, index * 7) || week.to !== addRotaDays(week.from, 6))
      return false;
    const remaining = new Map(needs);
    for (const { shiftId } of week.assignments) {
      const places = remaining.get(shiftId);
      if (!places) return false;
      remaining.set(shiftId, places - 1);
    }
    for (const { shiftId, staff } of week.missing) {
      if (staff <= 0 || remaining.get(shiftId) !== staff) return false;
      remaining.delete(shiftId);
    }
    return [...remaining.values()].every((n) => n === 0);
  });
}
