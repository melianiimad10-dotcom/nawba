import { fill } from './copy';
import { nextSunday, share, spread } from './model';

describe('fairness model', () => {
  it.each([
    ['2026-12-23', '2026-12-27'],
    ['2026-12-26', '2026-12-27'],
    ['2026-12-27', '2027-01-03'],
  ])('after %s the next Sunday is %s', (today, sunday) => {
    expect(nextSunday(today)).toBe(sunday);
  });

  it('measures bars and gaps, also without anyone', () => {
    expect([share(5, 10), share(3, 0)]).toEqual([50, 0]);
    expect([spread([2, 7.5, 4]), spread([])]).toEqual([5.5, 0]);
  });

  it('fills the marks of a sentence', () => {
    expect(fill('{n} of {total} {x}', { n: 1, total: 2 })).toBe('1 of 2 {x}');
  });
});
