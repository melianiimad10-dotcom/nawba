import type { PresenceEvent, PresenceRow, PresenceShift, PresenceTimeline } from '@nawba/shared';
import { iso, local, rowOf, shiftOf } from '@/app/(app)/dashboard/presence/presence.fixture';
import { HOUR, MINUTE } from '@/app/(app)/dashboard/presence/time-axis';
import { countPresence } from './control';
import { buildReplay, punchesUntil, replayState, type RoomFigures } from './replay';

const DATE = '2026-12-22';
const KEYS = ['onSite', 'expected', 'late', 'absent'] as const;
const pick = (figures: RoomFigures) => KEYS.map((key) => figures[key]);

/** Repeatable random numbers. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

interface Person {
  id: number;
  onLeave: boolean;
  windows: { date: string; start: number; end: number }[];
  events: PresenceEvent[];
}
const TYPES = ['check_in', 'check_out', 'break_start', 'break_end', 'temporary_exit', 'return'] as const;
const PLANS = [
  [],
  [[DATE, 8, 17]],
  [[DATE, 22, 30]],
  [['2026-12-21', -2, 6]],
  [['2026-12-21', -2, 6], [DATE, 22, 30]],
  [[DATE, 16, 24]],
] as [string, number, number][][];

function randomPerson(id: number, next: ReturnType<typeof random>): Person {
  const windows = PLANS[next(PLANS.length)].map(([date, start, end]) => ({
    date,
    start: local('0') + start * HOUR,
    end: local('0') + end * HOUR,
  }));
  const times: number[] = [];
  for (const { start, end } of windows) {
    if (next(6) === 0) continue;
    times.push(start + (next(80) - 20) * MINUTE);
    if (next(3) > 0) times.push(start + 3 * HOUR + next(3600_000), start + 4 * HOUR);
    if (next(4) > 0) times.push(end + (next(120) - 60) * MINUTE);
  }
  for (let extra = next(3); extra > 0; extra -= 1) times.push(local('0') + next(24 * HOUR));
  const usual = ['check_in', 'break_start', 'break_end', 'check_out'] as const;
  const events = times
    .sort((a, b) => a - b)
    .map((at, index) => ({
      id: `${id}-${index}`,
      type: next(5) === 0 ? TYPES[next(6)] : usual[Math.min(index % 4, 3)],
      source: 'qr' as const,
      occurredAt: new Date(at).toISOString(),
    }));
  return { id, onLeave: next(8) === 0, windows, events };
}

/** What the API answers when only the events before `before` exist. */
function answer(people: Person[], before: number, readAt: number, holiday: boolean): PresenceTimeline {
  const rows = people.map(({ id, onLeave, windows, events }): PresenceRow => {
    const known = events.filter(({ occurredAt }) => Date.parse(occurredAt) < before);
    const shifts = windows.map(({ date, start, end }): PresenceShift => {
      const within = known.filter(({ occurredAt }) => {
        const at = Date.parse(occurredAt);
        return at >= start - 2 * HOUR && at <= end + 4 * HOUR;
      });
      const plan = { date, start: new Date(start).toISOString(), end: new Date(end).toISOString() };
      const arrival = within.find(({ type }) => type === 'check_in');
      if (!arrival) {
        const away = onLeave && date === DATE ? 'on_leave' : 'absent';
        return shiftOf({ ...plan, status: holiday && date === DATE ? 'off' : away });
      }
      const at = Date.parse(arrival.occurredAt);
      const exit = within.filter(
        ({ type, occurredAt }) => type === 'check_out' && Date.parse(occurredAt) >= at,
      ).at(-1);
      return shiftOf({
        ...plan,
        checkInAt: arrival.occurredAt,
        checkOutAt: exit?.occurredAt ?? null,
        lateMinutes: Math.max(0, Math.round((at - start) / MINUTE) - 10),
        status: exit ? 'present' : 'missing_checkout',
      });
    });
    return { ...rowOf([], shifts), employeeId: `e-${id}`, branchId: `b-${id % 3}`, onLeave, events: known };
  });
  return {
    date: DATE, timezone: 'Africa/Algiers', dayStart: iso('0'), dayEnd: iso('24'),
    readAt: new Date(readAt).toISOString(), truncated: false, rows,
  };
}

const LATER = local('60');
/** On a holiday somebody planned stays away, which is how the day shows it. */
const away: Person = {
  id: 0, onLeave: false, events: [],
  windows: [{ date: DATE, start: local('8'), end: local('17') }],
};

describe('replayed day', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('gives at any instant what the dashboard gave then (%i)', (seed) => {
    const next = random(seed);
    const holiday = seed % 4 === 0;
    const people = [away, ...Array.from({ length: 24 }, (_, index) => randomPerson(index + 1, next))];
    const replay = buildReplay(answer(people, Infinity, LATER, holiday));
    const { start, end } = replay.span;
    const edges = people.flatMap(({ events, windows }) => [
      ...events.map(({ occurredAt }) => Date.parse(occurredAt)),
      ...windows.flatMap((w) => [w.start, w.start + 10 * MINUTE, w.end, w.end + 4 * HOUR]),
    ]);
    const instants = [
      start, end,
      ...edges.flatMap((at) => [at - 1, at, at + 1]),
      ...Array.from({ length: 150 }, () => start + next(end - start)),
    ].filter((at) => at >= start && at <= end);
    for (const at of instants) {
      const then = answer(people, at, at, holiday);
      const state = replayState(replay, at);
      expect(pick(state.total)).toEqual(pick(countPresence(then, then.rows)));
      for (const [id, figures] of state.branches)
        expect(pick(figures)).toEqual(
          pick(countPresence(then, then.rows.filter(({ branchId }) => branchId === id))),
        );
    }
  });

  it.each([11, 12, 13, 14])('ends with the lateness and absences of the dashboard (%i)', (seed) => {
    const next = random(seed);
    const day = answer(Array.from({ length: 40 }, (_, id) => randomPerson(id, next)), Infinity, LATER, false);
    const replay = buildReplay(day);
    const last = replayState(replay, replay.span.end).total;
    const dashboard = countPresence(day, day.rows);
    expect([last.late, last.absent]).toEqual([dashboard.late, dashboard.absent]);
    expect(punchesUntil(replay.punches, replay.span.end)).toBe(replay.punches.length);
    expect(replay.punches.filter(({ kind }) => kind === 'late')).toHaveLength(last.late);
  });

  it('gives the same state when played to an instant or jumped to', () => {
    const next = random(21);
    const replay = buildReplay(answer(Array.from({ length: 30 }, (_, id) => randomPerson(id, next)), Infinity, LATER, false));
    let at = replay.opening;
    let played = replayState(replay, at);
    while (at < replay.span.end) {
      at = Math.min(replay.span.end, at + 20_000 + next(90_000));
      played = replayState(replay, at);
    }
    replayState(replay, replay.span.start);
    expect(replayState(replay, at)).toEqual(played);
  });

  it('equals the live figures when today is replayed up to now', () => {
    const next = random(31);
    const people = Array.from({ length: 30 }, (_, id) => randomPerson(id, next));
    const now = local('11:07') + 1;
    const day = answer(people, now, now, false);
    const replay = buildReplay(day);
    expect(replay.span.end).toBe(now);
    expect(pick(replayState(replay, now).total)).toEqual(pick(countPresence(day, day.rows)));
  });
});

describe('span of the replay', () => {
  const day = (rows: PresenceRow[]): PresenceTimeline => ({
    date: DATE, timezone: 'Africa/Algiers', dayStart: iso('0'), dayEnd: iso('24'),
    readAt: iso('60'), truncated: false, rows,
  });

  it('follows a night shift past midnight, and keeps last night’s team until it leaves', () => {
    const night = shiftOf({ start: iso('22'), end: iso('30'), checkInAt: iso('22'), checkOutAt: iso('30'), status: 'present' });
    const before = shiftOf({ date: '2026-12-21', start: iso('-2'), end: iso('6'), checkInAt: iso('-2'), checkOutAt: iso('6'), status: 'present' });
    const replay = buildReplay(day([
      rowOf([['check_in', '22'], ['check_out', '30']], [night]),
      rowOf([['check_in', '-2'], ['check_out', '6']], [before], { employeeId: 'e-2' }),
    ]));
    expect(replay.span).toEqual({ start: local('0'), end: local('31') });
    const onSite = ['0', '5', '7', '23', '26', '30:30'].map((time) => replayState(replay, local(time)).total.onSite);
    expect(onSite).toEqual([1, 1, 0, 1, 1, 0]);
    expect(replay.punches.map(({ at }) => at)).toEqual([local('6'), local('22'), local('30')]);
  });

  it('tells an empty day from a day when everyone was absent', () => {
    expect(buildReplay(day([rowOf([], [])]))).toMatchObject({ active: false, punches: [], opening: local('0') });
    expect(buildReplay(day([rowOf()]))).toMatchObject({ active: true, punches: [] });
    expect(replayState(buildReplay(day([])), local('12')).total.onSite).toBe(0);
  });

  it('prepares 500 people quickly enough to stay unnoticed', () => {
    const next = random(41);
    const large = answer(Array.from({ length: 500 }, (_, id) => randomPerson(id, next)), Infinity, LATER, false);
    const begin = performance.now();
    const replay = buildReplay(large);
    const built = performance.now() - begin;
    const reading = performance.now();
    for (let index = 0; index < 1000; index += 1) replayState(replay, local('0') + index * MINUTE);
    const read = (performance.now() - reading) / 1000;
    process.stdout.write(`500 people: ${built.toFixed(0)} ms to prepare, ${read.toFixed(4)} ms per instant\n`);
    expect(built).toBeLessThan(3000);
    expect(read).toBeLessThan(2);
  });
});
