import type { RollCallDto, RollCallGroup, RollCallPerson, RollCallState } from '@nawba/shared';
import { countWall, findArrivals, initialsOf, pageOf, toWallSnapshot } from './wall';

const group = (id: string | null, name: string | null, branch = 'b1'): RollCallGroup => ({
  id, name, branchId: branch, branchName: `Place ${branch}`, expected: 0, present: 0, late: 0, missing: 0,
});
const person = (
  id: string, name: string, state: RollCallState, groupId: string | null = 'g1',
): RollCallPerson => ({
  id, name, number: `NUM-${id}`, groupId, state,
  arrivedAt: state === 'present' || state === 'late' ? '2026-12-25T07:58:00Z' : null,
  absence: state === 'missing' ? { reason: 'sick', justified: true, note: 'private note' } : null,
});
const dto = (people: RollCallPerson[], groups = [group('g1', 'A')], date = '2026-12-25'): RollCallDto => ({
  date, timezone: 'Africa/Algiers', readAt: `${date}T08:00:00Z`, open: true,
  totals: { expected: 0, present: 0, late: 0, missing: 0 }, groups, people,
});

describe('toWallSnapshot', () => {
  it('never lets a number, reason, note or leave through', () => {
    const text = JSON.stringify(
      toWallSnapshot(dto([person('1', 'Ali', 'missing'), person('2', 'Mona', 'on_leave')])),
    );
    for (const secret of ['NUM-', 'sick', 'private', 'justified', 'leave']) expect(text).not.toContain(secret);
  });

  it('keeps the same order when somebody arrives', () => {
    const order = (state: RollCallState) =>
      toWallSnapshot(dto([person('2', 'Zed', state), person('1', 'Ali', 'present')])).groups[0]!.people.map(({ id }) => id);
    expect(order('missing')).toEqual(['1', '2']);
    expect(order('present')).toEqual(['1', '2']);
  });

  it('leaves out empty groups and joins people without a known group', () => {
    const { groups } = toWallSnapshot(
      dto(
        [person('1', 'Ali', 'present', null), person('2', 'Mona', 'missing', 'gone'), person('3', 'Sami', 'late')],
        [group('g1', 'A'), group('g2', 'Empty'), group(null, null), group(null, null, 'b2')],
      ),
    );
    expect(groups.map(({ key, people }) => [key, people.length])).toEqual([['g1', 1], ['none', 2]]);
    expect(groups[0]!.place).toBe('Place b1');
  });

  it('counts a repeated person once but keeps two people with the same name', () => {
    const { groups } = toWallSnapshot(
      dto([person('1', 'Ali', 'present'), person('1', 'Ali', 'present'), person('2', 'Ali', 'missing')]),
    );
    expect(countWall(groups)).toMatchObject({ here: 1, expected: 2, missing: 1 });
  });

  it('gives no figure for an empty place', () => {
    const wall = toWallSnapshot(dto([], []));
    expect(wall.groups).toEqual([]);
    expect(countWall(wall.groups)).toEqual({ here: 0, expected: 0, late: 0, missing: 0, waiting: 0 });
  });
});

describe('countWall', () => {
  it('counts late people as here and later people apart, for 500 people', () => {
    const states: RollCallState[] = ['present', 'late', 'missing', 'waiting', 'off'];
    const people = Array.from({ length: 500 }, (_, i) => person(String(i), `P ${i}`, states[i % 5]!));
    expect(countWall(toWallSnapshot(dto(people)).groups)).toEqual({
      here: 200, expected: 400, late: 100, missing: 100, waiting: 100,
    });
  });
});

it('shows somebody who came unexpectedly without counting them', () => {
  const came = { ...person('1', 'Ali', 'off'), arrivedAt: '2026-12-25T07:58:00Z' };
  const { groups } = toWallSnapshot(dto([came]));
  expect(groups[0]!.people[0]).toMatchObject({ state: 'extra', arrivedAt: came.arrivedAt });
  expect(countWall(groups)).toMatchObject({ here: 0, expected: 0 });
});

describe('findArrivals', () => {
  const at = (state: RollCallState, date?: string) =>
    toWallSnapshot(dto([person('1', 'Ali', state), person('2', 'Mona', 'present')], undefined, date));

  it('reports a person once, when they arrive', () => {
    expect(findArrivals(at('missing'), at('late'))).toEqual([{ id: '1', groupKey: 'g1' }]);
    expect(findArrivals(at('late'), at('late'))).toEqual([]);
    expect(findArrivals(at('present'), at('missing'))).toEqual([]);
  });

  it('reports nothing for the first reading, a new day or a newly listed person', () => {
    expect(findArrivals(null, at('present'))).toEqual([]);
    expect(findArrivals(at('missing', '2026-12-24'), at('present'))).toEqual([]);
    expect(findArrivals(toWallSnapshot(dto([])), at('present'))).toEqual([]);
  });
});

describe('initialsOf', () => {
  it.each([
    ['Amine Benali', 'A. B.'],
    ['  élodie   de la Tour ', 'É. T.'],
    ['عبد الرحمن بن محمد العربي', 'ع. ع.'],
    ['مُحمد', 'م.'],
    ['', '–'],
    ['123', '–'],
  ])('%s', (name, initials) => expect(initialsOf(name)).toBe(initials));
});

describe('pageOf', () => {
  it('turns through every page and starts again', () => {
    const items = [1, 2, 3, 4, 5];
    expect([0, 1, 2, 3].map((turn) => pageOf(items, turn, 2).items)).toEqual([[1, 2], [3, 4], [5], [1, 2]]);
    expect(pageOf([], 4, 2)).toEqual({ page: 0, pages: 1, items: [] });
  });
});
