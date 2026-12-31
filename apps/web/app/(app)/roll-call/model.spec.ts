import type { RollCallDto, RollCallGroup, RollCallPerson } from '@nawba/shared';
import { rollCallCopy } from './copy';
import {
  chipsOf,
  countPeople,
  NO_GROUP,
  placeLabels,
  presumedPresent,
  rollCallCsv,
  sentences,
  unplannedIn,
  viewOf,
} from './model';

const totals = (expected: number, present: number, missing: number) => ({
  expected,
  present,
  late: 0,
  missing,
});
const person = (id: string, more: Partial<RollCallPerson> = {}): RollCallPerson => ({
  id,
  name: id,
  number: `N-${id}`,
  groupId: 'g',
  state: 'missing',
  arrivedAt: null,
  absence: null,
  ...more,
});
const group = (id: string | null, branchId: string, missing: number): RollCallGroup => ({
  id,
  name: id,
  branchId,
  branchName: branchId,
  ...totals(5, 5 - missing, missing),
});
const roll = (people: RollCallPerson[], groups: RollCallGroup[] = []): RollCallDto => ({
  date: '2026-03-10',
  timezone: 'Africa/Algiers',
  readAt: '2026-03-10T09:00:00.000Z',
  open: true,
  totals: totals(10, 7, 3),
  groups,
  people,
});

describe('sentences', () => {
  const say = (locale: 'fr' | 'en' | 'ar', counts: [number, number, number], past = false) =>
    sentences(totals(...counts), 'school', locale, past).join(' ').trim();

  it('agrees in French', () => {
    expect(say('fr', [32, 28, 4])).toBe('28 présents sur 32. Il manque 4 élèves.');
    expect(say('fr', [2, 1, 1])).toBe('1 présent sur 2. Il manque 1 élève.');
    expect(say('fr', [3, 0, 3])).toBe('0 présent sur 3. Il manque 3 élèves.');
    expect(say('fr', [3, 3, 0])).toBe('3 présents sur 3. Personne ne manque.');
    expect(say('fr', [32, 28, 4], true)).toBe('28 présents sur 32. Il manquait 4 élèves.');
    expect(say('fr', [0, 0, 0])).toBe('Aucun élève attendu.');
  });

  it('agrees in English', () => {
    expect(say('en', [32, 28, 4])).toBe('28 of 32 here. 4 students are missing.');
    expect(say('en', [2, 1, 1], true)).toBe('1 of 2 came. 1 student was missing.');
  });

  it('uses the counted forms of Arabic', () => {
    expect(say('ar', [32, 28, 4])).toBe('الحاضرون: 28 من 32. ينقص 4 تلاميذ.');
    const count = (n: number) => countPeople(n, 'school', 'ar');
    expect([1, 2, 10, 11, 100, 103].map(count)).toEqual([
      'تلميذ واحد',
      'تلميذان',
      '10 تلاميذ',
      '11 تلميذًا',
      '100 تلميذ',
      '103 تلاميذ',
    ]);
  });
});

describe('groups', () => {
  const groups = [group('g', 'a', 1), group(null, 'a', 1), group(null, 'b', 1)];

  it('joins people without a group from every place', () => {
    expect(chipsOf(groups).map(({ key, missing }) => [key, missing])).toEqual([
      ['g', 1],
      [NO_GROUP, 2],
    ]);
  });

  it('shows one group with its own counts', () => {
    const day = roll([person('1'), person('2', { groupId: null })], groups);
    const view = viewOf(day, NO_GROUP, null);
    expect(view.missing.map(({ id }) => id)).toEqual(['2']);
    expect(view.totals.missing).toBe(2);
    expect(viewOf(day, null, null).totals).toEqual(day.totals);
  });

  it('names places and groups after the kind', () => {
    const labels = placeLabels('school', 'fr', rollCallCopy.fr);
    expect([labels.noGroup, labels.everywhere]).toEqual([
      'Sans classe',
      'Ensemble des établissements',
    ]);
    expect(placeLabels('factory', 'ar', rollCallCopy.ar).everywhere).toBe('كل المواقع');
  });

  it('counts people without hours', () => {
    const timetable = {
      shifts: [],
      unplanned: [
        { groupId: 'g', people: 3 },
        { groupId: null, people: 2 },
      ],
    };
    expect([null, 'g', NO_GROUP].map((key) => unplannedIn(timetable, key))).toEqual([5, 3, 2]);
  });
});

describe('people', () => {
  it('keeps somebody whose reason is being written, even once arrived', () => {
    const day = roll([person('1', { state: 'present' }), person('2')]);
    expect(viewOf(day, null, '1').missing.map(({ id }) => id)).toEqual(['1', '2']);
    expect(viewOf(day, null, null).missing.map(({ id }) => id)).toEqual(['2']);
  });

  it('leaves the known absences out of "all present"', () => {
    const absence = { reason: 'sick' as const, justified: true, note: null };
    const people = [person('1'), person('2', { absence }), person('3', { state: 'late' })];
    expect(presumedPresent(people).map(({ id }) => id)).toEqual(['1']);
  });

  it('exports without formulas nor the text of a note', () => {
    const absence = { reason: 'sick' as const, justified: true, note: 'secret' };
    const csv = rollCallCsv(
      roll([]),
      [person('1', { name: '=1+1', absence }), person('2', { arrivedAt: '2026-03-10T07:05:00Z' })],
      'school',
      'fr',
      rollCallCopy.fr,
    );
    expect(csv).toContain('"Date";"Classe"');
    expect(csv).toContain(`"'=1+1"`);
    expect(csv).toContain('"Malade";"oui"');
    expect(csv).toContain('"08:05"');
    expect(csv).not.toContain('secret');
  });
});
