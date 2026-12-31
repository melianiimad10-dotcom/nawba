import type { Punch, Replay } from './replay';
import { drawReplay, groupPunches, keyTarget, shiftDate, todayIn } from './replay-view';
import { WaveQueue, WAVE_SECONDS, WAVE_SLOTS } from './replay-waves';

const punch = (id: number, at: number, change: Partial<Punch> = {}): Punch => ({
  id: `p-${id}`, at, type: 'check_in', kind: 'in', name: `N${id}`, branchId: 'a', branchName: 'A', ...change,
});

describe('waves', () => {
  it('starts fewer than three times a second and never replaces a visible wave', () => {
    const queue = new WaveQueue();
    const starts: number[] = [];
    const waves: number[] = [];
    for (let now = 0; now < 20_000; now += 16) {
      queue.add(Array.from({ length: 40 }, (_, id) => punch(id, 0, { branchId: `b-${id}`, kind: id % 2 ? 'in' : 'out' })));
      const batch = queue.take(now);
      if (batch.length) starts.push(now);
      batch.forEach(() => waves.push(now));
    }
    for (const from of starts)
      expect(starts.filter((at) => at >= from && at < from + 1000).length).toBeLessThanOrEqual(3);
    waves.forEach((at, index) => {
      const later = waves[index + WAVE_SLOTS];
      if (later !== undefined) expect(later - at).toBeGreaterThanOrEqual(WAVE_SECONDS * 1000);
    });
  });

  it('groups the punches of a branch and keeps arrivals apart from departures', () => {
    const queue = new WaveQueue();
    queue.add([punch(1, 0), punch(2, 0), punch(3, 0, { kind: 'out' })]);
    expect(queue.take(0)).toEqual([{ branchId: 'a', kind: 'in' }]);
    expect(queue.take(100)).toEqual([]);
    expect(queue.take(400)).toEqual([{ branchId: 'a', kind: 'out' }]);
    queue.add([punch(4, 0)]);
    queue.clear();
    expect(queue.take(5000)).toEqual([]);
  });
});

describe('feed of the replay', () => {
  it('puts the punches of one minute and branch on one line, newest first', () => {
    const list = [punch(1, 0), punch(2, 10_000), punch(3, 20_000, { kind: 'late' }), punch(4, 70_000)];
    const lines = (known: number, limit = 9) =>
      groupPunches(list, known, limit).map(({ id, count }) => [id, count]);
    expect(lines(4)).toEqual([['p-4', 1], ['p-3', 1], ['p-1', 2]]);
    expect(lines(1)).toEqual([['p-1', 1]]);
    expect(lines(4, 1)).toEqual([['p-4', 1]]);
    expect(lines(0)).toEqual([]);
  });
});

describe('time bar', () => {
  const span = { start: 0, end: 3_600_000 };

  it('moves with the keys and stops at both ends', () => {
    expect(keyTarget('ArrowRight', false, 0, span)).toBe(300_000);
    expect(keyTarget('ArrowRight', true, 3_000_000, span)).toBe(3_600_000);
    expect(keyTarget('ArrowLeft', false, 60_000, span)).toBe(0);
    expect([keyTarget('Home', false, 9, span), keyTarget('End', false, 9, span)]).toEqual([0, 3_600_000]);
    expect(keyTarget('a', false, 9, span)).toBeNull();
  });

  it('draws the day, counting late arrivals among the arrivals', () => {
    const figures = { onSite: 2, expected: 4, late: 0, absent: 0 };
    const replay = {
      span, punches: [punch(1, 0), punch(2, 3_600_000, { kind: 'late' }), punch(3, 9, { type: 'check_out', kind: 'out' })],
      total: [{ at: 0, figures }], branches: new Map(),
    } as unknown as Replay;
    const chart = drawReplay(replay);
    expect(chart.peak).toBe(4);
    expect(chart.onSite.startsWith('M0.0 53.0')).toBe(true);
    expect([chart.lanes.arrivals.count, chart.lanes.late.count, chart.lanes.departures.count]).toEqual([2, 1, 1]);
    expect(Object.values(chart.lanes).map(({ path }) => path).join('') + chart.expected).not.toContain('NaN');
  });

  it('counts days in the company’s time zone', () => {
    expect(todayIn('Africa/Algiers', new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(shiftDate('2027-01-01', -1)).toBe('2026-12-31');
  });
});
