import {
  addRotaDays,
  SWAP_MAX_DAYS,
  SWAP_SIDES,
  type SwapColleagueDto,
  type SwapDay,
  type SwapDayShift,
  type SwapDto,
  type SwapProblem,
  type SwapSide,
  type SwapStatus,
} from '@nawba/shared';
import type { BadgeTone } from '@/components/ui/badge';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { SwapsCopy } from './copy';

export type SwapNames = Record<SwapSide, string>;

/** Each swap appears once: a decision or an answer comes before the history. */
export function groupSwaps(swaps: SwapDto[]) {
  return {
    decide: swaps.filter(({ canDecide }) => canDecide),
    answer: swaps.filter(({ canAnswer }) => canAnswer),
    mine: swaps.filter(({ mySide, canAnswer }) => mySide && !canAnswer),
  };
}

export const STATUS_TONES: Record<SwapStatus, BadgeTone> = {
  waiting_colleague: 'warning',
  waiting_manager: 'warning',
  approved: 'success',
  declined: 'danger',
  rejected: 'danger',
  cancelled: 'neutral',
};

/** "You" replaces the caller's own name, who is also shown first. */
export function namesFor(
  swap: Pick<SwapDto, 'requesterName' | 'colleagueName' | 'mySide'>,
  t: SwapsCopy,
): SwapNames {
  return {
    requester: swap.mySide === 'requester' ? t.you : swap.requesterName,
    colleague: swap.mySide === 'colleague' ? t.you : swap.colleagueName,
  };
}

export const sidesFor = (mySide: SwapSide | null): SwapSide[] =>
  mySide === 'colleague' ? ['colleague', 'requester'] : [...SWAP_SIDES];

/** Before and after of one person: after is what the other one had. */
export function changesOf(days: SwapDay[], side: SwapSide) {
  const other: SwapSide = side === 'requester' ? 'colleague' : 'requester';
  return days.map((day) => ({ date: day.date, before: day[side], after: day[other] }));
}

const clock = (minute: number) =>
  [Math.floor(minute / 60) % 24, minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

export const hoursOf = ({ startMinute, endMinute }: SwapDayShift) =>
  `${clock(startMinute)}–${clock(endMinute)}`;

/** Dates have no time: they are read as written, in no time zone. */
export function showDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ' : locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export function problemText(
  problem: SwapProblem,
  names: SwapNames,
  locale: Locale,
  t: SwapsCopy,
): string {
  return fill(t.problems[problem.kind], {
    name: problem.side ? names[problem.side] : '',
    date: problem.date ? showDay(problem.date, locale) : '',
    // French short months already end with a full stop.
  }).replace(/\.\.$/, '.');
}

/** Shift names of a colleague, each once, in the order of the days. */
export function shiftNames({ days }: SwapColleagueDto, t: SwapsCopy): string {
  return [...new Set(days.map(({ shiftName }) => shiftName ?? t.noShift))].join(', ');
}

/** Keeps the last day between the first one and a week later. */
export function clampEnd(from: string, to: string): string {
  if (!from) return to;
  const latest = addRotaDays(from, SWAP_MAX_DAYS - 1);
  if (to < from) return from;
  return to > latest ? latest : to;
}
