import { WORDS } from '@/lib/vocabulary';
import type { WallGroup } from '@/lib/wall';
import { wallCopy } from './copy';
import { showGroups } from './wall-view';

const groups: WallGroup[] = [
  {
    key: 'none',
    name: null,
    place: null,
    people: [
      { id: '1', name: 'Amine Benali', state: 'late', arrivedAt: '2026-12-25T07:12:00Z' },
      { id: '2', name: 'Mona Saadi', state: 'missing', arrivedAt: null },
    ],
  },
];

describe('showGroups', () => {
  it('gives the state in words with the local time', () => {
    const [group] = showGroups(groups, 'Africa/Algiers', wallCopy.fr, WORDS.school.fr, false);
    expect(group).toMatchObject({ name: 'Sans classe', counts: { here: 1, expected: 2 } });
    expect(group!.people.map(({ label, detail }) => [label, detail])).toEqual([
      ['Amine Benali', 'Retard 08:12'],
      ['Mona Saadi', 'Absent'],
    ]);
  });

  it('lets no name through when names are hidden', () => {
    const text = JSON.stringify(showGroups(groups, 'Africa/Algiers', wallCopy.ar, WORDS.school.ar, true));
    expect(text).toContain('A. B.');
    for (const name of ['Amine', 'Benali', 'Mona', 'Saadi']) expect(text).not.toContain(name);
  });
});
