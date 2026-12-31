import type { RollCallDto, RollCallPerson, RollCallState } from '@nawba/shared';

/**
 * What a public screen may say. Leave and days off look the same on purpose.
 * `extra` is somebody who came without being expected.
 */
export type WallState = 'present' | 'late' | 'extra' | 'missing' | 'waiting' | 'off';

export interface WallPerson {
  id: string;
  name: string;
  state: WallState;
  /** ISO time, only for someone who is here. */
  arrivedAt: string | null;
}

export interface WallGroup {
  key: string;
  /** Null for the people who belong to no group. */
  name: string | null;
  /** Given only when the screen shows several places. */
  place: string | null;
  /** By name, so that nobody changes place when they arrive. */
  people: WallPerson[];
}

/** Everything that leaves the server for this screen, and nothing more. */
export interface WallSnapshot {
  date: string;
  timezone: string;
  readAt: string;
  /** The only place shown, when there is one. */
  place: string | null;
  groups: WallGroup[];
}

export interface WallCounts {
  here: number;
  expected: number;
  late: number;
  missing: number;
  waiting: number;
}

export interface Arrival {
  id: string;
  groupKey: string;
}

const NO_GROUP = 'none';
const STATES: Record<RollCallState, WallState> = {
  present: 'present',
  late: 'late',
  missing: 'missing',
  waiting: 'waiting',
  on_leave: 'off',
  off: 'off',
};

export const isHere = ({ state }: Pick<WallPerson, 'state'>) =>
  state === 'present' || state === 'late' || state === 'extra';

function toPerson({ id, name, state, arrivedAt }: RollCallPerson): WallPerson {
  const shown = STATES[state] === 'off' && arrivedAt ? 'extra' : STATES[state];
  return { id, name: name.trim(), state: shown, arrivedAt: isHere({ state: shown }) ? arrivedAt : null };
}

const byName = (a: WallPerson, b: WallPerson) =>
  a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);

/**
 * Keep only what a public screen shows: no staff number, reason, note or kind
 * of absence. Groups without anybody are left out.
 */
export function toWallSnapshot(dto: RollCallDto): WallSnapshot {
  const places = new Set(dto.groups.map(({ branchId }) => branchId));
  const groups = new Map<string, WallGroup>();
  for (const { id, name, branchName } of dto.groups) {
    if (id === null || groups.has(id)) continue;
    groups.set(id, { key: id, name, place: places.size > 1 ? branchName : null, people: [] });
  }
  const rest: WallGroup = { key: NO_GROUP, name: null, place: null, people: [] };
  const seen = new Set<string>();
  for (const person of dto.people) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    const group = person.groupId === null ? rest : (groups.get(person.groupId) ?? rest);
    group.people.push(toPerson(person));
  }
  const filled = [...groups.values(), rest].filter(({ people }) => people.length > 0);
  for (const { people } of filled) people.sort(byName);
  return {
    date: dto.date,
    timezone: dto.timezone,
    readAt: dto.readAt,
    place: places.size === 1 ? (dto.groups[0]?.branchName ?? null) : null,
    groups: filled,
  };
}

/**
 * Same figures as the roll call: `expected` includes the people due later, and
 * somebody who was not expected is shown but not counted.
 */
export function countWall(groups: WallGroup[]): WallCounts {
  const counts: WallCounts = { here: 0, expected: 0, late: 0, missing: 0, waiting: 0 };
  for (const person of groups.flatMap(({ people }) => people)) {
    if (person.state === 'present' || person.state === 'late') counts.here += 1;
    if (person.state === 'late') counts.late += 1;
    if (person.state === 'missing') counts.missing += 1;
    if (person.state === 'waiting') counts.waiting += 1;
  }
  counts.expected = counts.here + counts.missing + counts.waiting;
  return counts;
}

/** People who were not here in the previous reading of the same day and now are. */
export function findArrivals(before: WallSnapshot | null, after: WallSnapshot): Arrival[] {
  if (!before || before.date !== after.date) return [];
  const away = new Set(
    before.groups.flatMap(({ people }) => people.filter((p) => !isHere(p)).map(({ id }) => id)),
  );
  return after.groups.flatMap(({ key, people }) =>
    people.filter((p) => isHere(p) && away.has(p.id)).map(({ id }) => ({ id, groupKey: key })),
  );
}

/** First letter of a word, without the Arabic article or marks around it. */
function firstLetter(word: string): string {
  const bare = /^ال\p{L}{2,}/u.test(word) ? word.slice(2) : word;
  return (/\p{L}/u.exec(bare)?.[0] ?? '').toLocaleUpperCase();
}

/** Initials of the first and last words of a name: "A. B.". */
export function initialsOf(name: string): string {
  const letters = name.normalize('NFC').split(/[\s-]+/u).map(firstLetter).filter(Boolean);
  const kept = letters.length > 1 ? [letters[0], letters[letters.length - 1]] : letters;
  return kept.length ? kept.map((letter) => `${letter}.`).join(' ') : '–';
}

/** One page of a list that turns by itself; the page number may keep growing. */
export function pageOf<T>(items: T[], turn: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = turn % pages;
  return { page, pages, items: items.slice(page * size, (page + 1) * size) };
}
