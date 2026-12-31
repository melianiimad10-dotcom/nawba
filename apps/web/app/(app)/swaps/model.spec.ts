import type { SwapDay, SwapDto } from '@nawba/shared';
import { swapsCopy } from './copy';
import {
  changesOf,
  clampEnd,
  groupSwaps,
  hoursOf,
  namesFor,
  problemText,
  shiftNames,
  sidesFor,
} from './model';

const t = swapsCopy.en;
const swap = (id: string, more: Partial<SwapDto>) =>
  ({ id, mySide: null, canAnswer: false, canDecide: false, ...more }) as SwapDto;
const shift = (name: string, startMinute: number, endMinute: number) => ({
  shiftId: name,
  name,
  startMinute,
  endMinute,
  works: true,
});

describe('swaps model', () => {
  it('puts each swap in one list', () => {
    const groups = groupSwaps([
      swap('decide', { canDecide: true }),
      swap('answer', { mySide: 'colleague', canAnswer: true }),
      swap('asked', { mySide: 'requester' }),
    ]);
    expect(Object.values(groups).map((list) => list.map(({ id }) => id))).toEqual([
      ['decide'],
      ['answer'],
      ['asked'],
    ]);
  });

  it('shows the caller first, as "you"', () => {
    const people = { requesterName: 'Amina', colleagueName: 'Bilal' };
    expect(namesFor({ ...people, mySide: 'colleague' }, t)).toEqual({
      requester: 'Amina',
      colleague: 'You',
    });
    expect([sidesFor('colleague')[0], sidesFor(null)[0]]).toEqual(['colleague', 'requester']);
  });

  it('gives each person the shift of the other', () => {
    const morning = shift('Morning', 480, 960);
    const night = shift('Night', 1320, 360);
    const days: SwapDay[] = [{ date: '2027-01-04', requester: morning, colleague: night }];
    expect(changesOf(days, 'requester')).toEqual([
      { date: '2027-01-04', before: morning, after: night },
    ]);
    expect(changesOf(days, 'colleague')[0].after).toBe(morning);
    expect([hoursOf(night), hoursOf(shift('x', 960, 1440))]).toEqual(['22:00–06:00', '16:00–00:00']);
  });

  it.each(['fr', 'en', 'ar'] as const)('fills every problem in %s', (locale) => {
    const copy = swapsCopy[locale];
    for (const kind of Object.keys(copy.problems) as (keyof typeof copy.problems)[]) {
      const text = problemText(
        { kind, side: 'requester', date: '2027-01-04' },
        { requester: 'Amina', colleague: 'Bilal' },
        locale,
        copy,
      );
      expect(text).not.toMatch(/[{}]|\.\./);
    }
  });

  it('lists shift names once', () => {
    const days = ['Night', 'Night', null].map((shiftName, index) => ({
      date: `2027-01-0${index + 1}`,
      shiftName,
    }));
    expect(shiftNames({ id: 'a', name: 'Amina', days }, t)).toBe('Night, No shift');
  });

  it.each([
    ['2027-01-04', '2027-01-01', '2027-01-04'],
    ['2027-01-04', '2027-01-06', '2027-01-06'],
    ['2027-01-04', '2027-02-01', '2027-01-10'],
    ['', '2027-02-01', '2027-02-01'],
  ])('from %s, %s becomes %s', (from, to, expected) => {
    expect(clampEnd(from, to)).toBe(expected);
  });
});
