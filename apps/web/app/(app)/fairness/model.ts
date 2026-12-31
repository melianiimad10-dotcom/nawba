import { addRotaDays, rotaWeekday, type RotaPreviewDto } from '@nawba/shared';

const SUNDAY = 7;

/** The Algerian working week starts on Sunday. */
export function nextSunday(today: string): string {
  const days = SUNDAY - (rotaWeekday(today) % SUNDAY);
  return addRotaDays(today, days);
}

/** Position of a value on a bar, in percent of the highest one. */
export function share(value: number, highest: number): number {
  return highest > 0 ? Math.min(100, Math.round((value / highest) * 1000) / 10) : 0;
}

export function spread(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round((Math.max(...values) - Math.min(...values)) * 10) / 10;
}

export function planSpread({ plan }: RotaPreviewDto) {
  return {
    before: spread(plan.totals.map(({ before }) => before)),
    after: spread(plan.totals.map(({ after }) => after)),
  };
}
