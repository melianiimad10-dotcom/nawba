import { MINUTE, type Span } from '@/app/(app)/dashboard/presence/time-axis';
import { replayState, type Punch, type Replay } from './replay';

/** Punches of the same kind, branch and minute, shown on one line. */
export interface PunchGroup {
  /** The oldest punch: it is stable while the group grows. */
  id: string;
  first: Punch;
  count: number;
}

/** Latest groups among the first `known` punches, newest first. */
export function groupPunches(
  punches: readonly Punch[],
  known: number,
  limit: number,
): PunchGroup[] {
  const groups = new Map<string, PunchGroup>();
  for (let index = known - 1; index >= 0; index -= 1) {
    const punch = punches[index];
    const minute = Math.floor(punch.at / MINUTE);
    const key = `${minute}:${punch.branchId}:${punch.type}:${punch.kind}`;
    const group = groups.get(key);
    if (group) {
      group.id = punch.id;
      group.first = punch;
      group.count += 1;
    } else {
      if (groups.size === limit) break;
      groups.set(key, { id: punch.id, first: punch, count: 1 });
    }
  }
  return [...groups.values()];
}

const WIDTH = 1000;
const SAMPLES = 480;
const BINS = 240;

/** Drawing of the day in a 1000 × 100 box, time from left to right. */
export interface ReplayChart {
  onSite: string;
  expected: string;
  lanes: Record<'arrivals' | 'late' | 'departures', { path: string; count: number }>;
  peak: number;
}

/** A bar for each period with a punch; its height grows with the number. */
function lanePath(times: number[], { start, end }: Span): string {
  const bins = new Array<number>(BINS).fill(0);
  for (const at of times)
    bins[Math.min(BINS - 1, Math.floor(((at - start) / (end - start)) * BINS))] += 1;
  const most = Math.max(1, ...bins);
  const width = WIDTH / BINS;
  return bins
    .map((count, index) => {
      if (count === 0) return '';
      const height = 30 + 70 * Math.sqrt(count / most);
      return `M${(index * width).toFixed(1)} 100v${(-height).toFixed(1)}h${(width * 0.7).toFixed(1)}V100z`;
    })
    .join('');
}

/** Curves of people on site and expected, with the three lanes of punches. */
export function drawReplay(replay: Replay): ReplayChart {
  const { span, punches } = replay;
  const figures = Array.from({ length: SAMPLES + 1 }, (_, index) => {
    const at = Math.round(span.start + ((span.end - span.start) * index) / SAMPLES);
    return replayState(replay, at).total;
  });
  const peak = figures.reduce((most, { onSite, expected }) => Math.max(most, onSite, expected), 0);
  const line = (key: 'onSite' | 'expected') =>
    figures
      .map((figure, index) => {
        const x = ((index * WIDTH) / SAMPLES).toFixed(1);
        const y = (100 - (figure[key] / Math.max(1, peak)) * 94).toFixed(1);
        return index === 0 ? `M${x} ${y}` : `H${x}V${y}`;
      })
      .join('');
  const lane = (test: (punch: Punch) => boolean) => {
    const times = punches.filter(test).map(({ at }) => at);
    return { path: lanePath(times, span), count: times.length };
  };
  return {
    onSite: line('onSite'),
    expected: line('expected'),
    lanes: {
      arrivals: lane(({ type }) => type === 'check_in'),
      late: lane(({ kind }) => kind === 'late'),
      departures: lane(({ type }) => type === 'check_out'),
    },
    peak,
  };
}

/** Calendar day `days` away from `date`. */
export function shiftDate(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Today's calendar day in the company's time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const STEP = 5 * MINUTE;
const LEAP = 30 * MINUTE;

/** Instant reached with a key, or null when the key is not one of ours. */
export function keyTarget(key: string, leap: boolean, at: number, span: Span): number | null {
  const by = leap ? LEAP : STEP;
  const clamp = (value: number) => Math.min(span.end, Math.max(span.start, value));
  if (key === 'ArrowRight') return clamp(at + by);
  if (key === 'ArrowLeft') return clamp(at - by);
  if (key === 'Home') return span.start;
  return key === 'End' ? span.end : null;
}
