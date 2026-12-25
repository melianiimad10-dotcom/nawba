import type { Span } from './time-axis';

/** The count holds from `at` until the next step. */
export interface Step {
  at: number;
  count: number;
}

/** How many intervals are open at each instant. Ends are exclusive. */
export function countOpen(spans: Span[]): Step[] {
  const changes = new Map<number, number>();
  const add = (at: number, by: number) => changes.set(at, (changes.get(at) ?? 0) + by);
  for (const { start, end } of spans) {
    if (end <= start) continue;
    add(start, 1);
    add(end, -1);
  }
  let count = 0;
  return [...changes]
    .filter(([, change]) => change !== 0)
    .sort(([a], [b]) => a - b)
    .map(([at, change]) => ({ at, count: (count += change) }));
}

/** Count at one instant: that of the last step at or before it. */
export function countAt(steps: Step[], at: number): number {
  let low = 0;
  let high = steps.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (steps[middle].at <= at) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? 0 : steps[low - 1].count;
}

export const peak = (steps: Step[]) =>
  steps.reduce((highest, { count }) => Math.max(highest, count), 0);

/** Steps cut to a view, starting with the count in force at its left edge. */
export function stepsWithin(steps: Step[], view: Span): Step[] {
  return [
    { at: view.start, count: countAt(steps, view.start) },
    ...steps.filter(({ at }) => at > view.start && at < view.end),
  ];
}
