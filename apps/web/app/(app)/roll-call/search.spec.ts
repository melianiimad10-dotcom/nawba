import type { RollCallPerson } from '@nawba/shared';
import type { RollView } from './model';
import { normalize, searchRoll } from './search';

/** Invented people only. */
const person = (
  id: string,
  name: string,
  number: string,
  more: Partial<RollCallPerson> = {},
): RollCallPerson => ({
  id,
  name,
  number,
  groupId: 'g',
  state: 'missing',
  arrivedAt: null,
  absence: null,
  ...more,
});

const view = (): RollView => ({
  totals: { expected: 6, present: 2, late: 1, missing: 1 },
  missing: [person('m', 'Éloïse Martin', 'E-101')],
  here: [
    person('p', 'Karim Benali', 'E-102', { state: 'present', arrivedAt: '2026-03-10T07:00:00Z' }),
    person('l', 'أَحْمَد بن علي', 'E-٢٠٣', { state: 'late', arrivedAt: '2026-03-10T07:20:00Z' }),
  ],
  waiting: [person('w', 'Lina Haddad', 'E-104', { state: 'waiting' })],
  others: [
    person('v', 'Yacine Martin', 'E-105', { state: 'on_leave' }),
    person('o', 'Sara Ould', 'E-106', { state: 'off' }),
  ],
});

const ids = (result: RollView) => ({
  missing: result.missing.map(({ id }) => id),
  here: result.here.map(({ id }) => id),
  waiting: result.waiting.map(({ id }) => id),
  others: result.others.map(({ id }) => id),
});

describe('normalize', () => {
  it('folds case, Latin accents, Arabic marks, tatweel and Arabic digits', () => {
    expect(normalize('ÉLOÏSE')).toBe('eloise');
    expect(normalize('أَحْمَد')).toBe('احمد');
    expect(normalize('إسلام آمنة')).toBe('اسلام امنة');
    expect(normalize('محـــمد')).toBe('محمد');
    expect(normalize('٠١٢٣٤٥٦٧٨٩ ۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789 0123456789');
  });
});

describe('searchRoll', () => {
  it('gives back the same view for an empty or blank query', () => {
    const original = view();
    expect(searchRoll(original, '')).toBe(original);
    expect(searchRoll(original, '   \t ')).toBe(original);
  });

  it('finds people in every list, whatever their state', () => {
    expect(ids(searchRoll(view(), 'martin'))).toEqual({
      missing: ['m'],
      here: [],
      waiting: [],
      others: ['v'],
    });
    expect(ids(searchRoll(view(), 'e-1'))).toEqual({
      missing: ['m'],
      here: ['p'],
      waiting: ['w'],
      others: ['v', 'o'],
    });
  });

  it('matches part of a name or of a number', () => {
    expect(ids(searchRoll(view(), 'adda')).waiting).toEqual(['w']);
    expect(ids(searchRoll(view(), '106')).others).toEqual(['o']);
  });

  it('ignores case and accents on both sides', () => {
    expect(ids(searchRoll(view(), 'ELOISE')).missing).toEqual(['m']);
    expect(ids(searchRoll(view(), 'éLoÏ')).missing).toEqual(['m']);
    expect(ids(searchRoll(view(), 'kärim')).here).toEqual(['p']);
  });

  it('ignores Arabic marks and reads Arabic digits as Western ones', () => {
    expect(ids(searchRoll(view(), 'احمد')).here).toEqual(['l']);
    expect(ids(searchRoll(view(), 'أَحْمَد')).here).toEqual(['l']);
    expect(ids(searchRoll(view(), '203')).here).toEqual(['l']);
    expect(ids(searchRoll(view(), '١٠٢')).here).toEqual(['p']);
  });

  it('needs every word, in any order, in the name or the number', () => {
    expect(ids(searchRoll(view(), 'martin yacine'))).toEqual({
      missing: [],
      here: [],
      waiting: [],
      others: ['v'],
    });
    expect(ids(searchRoll(view(), '  101   martin '))).toEqual({
      missing: ['m'],
      here: [],
      waiting: [],
      others: [],
    });
    expect(ids(searchRoll(view(), 'martin 102')).missing).toEqual([]);
  });

  it('returns empty lists when nobody matches', () => {
    expect(ids(searchRoll(view(), 'zzz'))).toEqual({ missing: [], here: [], waiting: [], others: [] });
  });

  it('keeps the totals of the group and changes nothing in the view', () => {
    const original = view();
    const snapshot = JSON.parse(JSON.stringify(original)) as RollView;
    const result = searchRoll(original, 'karim');
    expect(result).not.toBe(original);
    expect(result.totals).toBe(original.totals);
    expect(result.totals).toEqual({ expected: 6, present: 2, late: 1, missing: 1 });
    expect(original).toEqual(snapshot);
    expect(result.here[0]).toBe(original.here[0]);
  });
});
