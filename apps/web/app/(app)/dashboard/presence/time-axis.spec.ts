import {
  axisTicks,
  clampView,
  clockLabel,
  HOUR,
  MIN_SPAN,
  panView,
  revealView,
  toTime,
  toX,
  zoomView,
} from './time-axis';

const ALGIERS = 'Africa/Algiers';
const at = (iso: string) => Date.parse(iso);
const day = { start: at('2026-12-21T23:00:00Z'), end: at('2026-12-22T23:00:00Z') };
const labels = (view: typeof day, width: number, zone: string) =>
  axisTicks(view, width, zone).map(({ label }) => label);

describe('view', () => {
  it('stops at the edges without changing its length', () => {
    const view = { start: day.start, end: day.start + 6 * HOUR };
    expect(panView(view, -1, day)).toEqual(view);
    expect(panView(view, 10, day)).toEqual({ start: day.end - 6 * HOUR, end: day.end });
  });

  it('never exceeds the day nor the closest zoom', () => {
    expect(zoomView(day, 4, day.start, day)).toEqual(day);
    const close = zoomView(day, 0.000001, day.start + 12 * HOUR, day);
    expect(close.end - close.start).toBe(MIN_SPAN);
    expect(clampView({ start: 0, end: 1e15 }, day)).toEqual(day);
  });

  it('keeps the instant under the pointer in place while zooming', () => {
    const anchor = day.start + 9 * HOUR;
    const next = zoomView(day, 0.5, anchor, day);
    expect(toX(anchor, next, 1000)).toBeCloseTo(toX(anchor, day, 1000), 6);
    expect(toTime(toX(anchor, next, 1000), next, 1000)).toBeCloseTo(anchor, 3);
  });

  it('slides only when the instant leaves the view', () => {
    const view = { start: day.start + 6 * HOUR, end: day.start + 10 * HOUR };
    expect(revealView(view, view.start + HOUR, day)).toBe(view);
    for (const target of [day.start + 2 * HOUR, day.start + 20 * HOUR]) {
      const next = revealView(view, target, day);
      expect(next.end - next.start).toBeCloseTo(4 * HOUR, 3);
      expect(target > next.start && target < next.end).toBe(true);
    }
  });
});

describe('axisTicks', () => {
  it('labels local hours in Algiers, with both midnights', () => {
    const ticks = axisTicks(day, 1440, ALGIERS);
    expect(ticks).toHaveLength(25);
    expect(ticks[8]).toEqual({ at: at('2026-12-22T07:00:00Z'), label: '08:00', midnight: false });
    expect(ticks.filter(({ midnight }) => midnight)).toHaveLength(2);
  });

  it('spaces labels by width and refines them when zoomed', () => {
    expect(labels(day, 360, ALGIERS)).toEqual(['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '00:00']);
    const close = { start: day.start + 8 * HOUR, end: day.start + 8.5 * HOUR };
    expect(labels(close, 300, ALGIERS)).toEqual(['08:00', '08:15', '08:30']);
  });

  it('skips the missing hour and repeats the doubled one', () => {
    const spring = { start: at('2026-03-28T23:00:00Z'), end: at('2026-03-29T22:00:00Z') };
    expect(labels(spring, 1440, 'Europe/Paris')).not.toContain('02:00');
    const autumn = { start: at('2026-10-24T22:00:00Z'), end: at('2026-10-25T23:00:00Z') };
    expect(labels(autumn, 1500, 'Europe/Paris').filter((label) => label === '02:00')).toHaveLength(2);
  });

  it('follows zones offset by 45 minutes', () => {
    const view = { start: at('2026-12-21T18:15:00Z'), end: at('2026-12-22T18:15:00Z') };
    expect(labels(view, 360, 'Asia/Kathmandu')[2]).toBe('08:00');
    expect(clockLabel(view.start, 'Asia/Kathmandu')).toBe('00:00');
  });
});
