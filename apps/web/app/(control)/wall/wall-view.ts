import type { SceneBlock } from '@/components/scene/wall-scene';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Words } from '@/lib/vocabulary';
import { countWall, initialsOf, type WallCounts, type WallGroup, type WallState } from '@/lib/wall';
import type { WallCopy } from './copy';

export interface ShownPerson {
  id: string;
  label: string;
  /** The state in words, with the time for someone who is here. */
  detail: string;
  state: WallState;
}

export interface ShownGroup {
  key: string;
  name: string;
  counts: WallCounts;
  people: ShownPerson[];
}

/** Hours and minutes of the place, with Latin digits in every language. */
export const timeFormat = (timeZone: string) =>
  new Intl.DateTimeFormat('fr-DZ', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });

/** Texts of the screen. With names hidden, no name goes further than here. */
export function showGroups(
  groups: WallGroup[],
  timezone: string,
  t: WallCopy,
  words: Words,
  hidden: boolean,
): ShownGroup[] {
  const time = timeFormat(timezone);
  return groups.map((group) => ({
    key: group.key,
    name: [group.name ?? interpolate(t.noGroup, { group: words.group }), group.place]
      .filter(Boolean)
      .join(' · '),
    counts: countWall([group]),
    people: group.people.map(({ id, name, state, arrivedAt }) => ({
      id,
      state,
      label: hidden ? initialsOf(name) : name,
      detail: arrivedAt
        ? `${t.states[state]} ${time.format(new Date(arrivedAt))}`
        : t.states[state],
    })),
  }));
}

export const toBlocks = (groups: ShownGroup[]): SceneBlock[] =>
  groups.map(({ key, people }) => ({ key, people }));
