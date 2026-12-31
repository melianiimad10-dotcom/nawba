import { iso, local, rowOf } from './presence.fixture';
import { knownInstant, newEvents } from './use-presence';

jest.mock('next/navigation', () => ({ useRouter: jest.fn() }));

const view = (events: Parameters<typeof rowOf>[0], date = '2026-12-22') => ({
  date, timezone: 'Africa/Algiers', dayStart: iso('0'), dayEnd: iso('24'), readAt: iso('10'),
  truncated: false, rows: [rowOf(events)],
});

describe('knownInstant', () => {
  const read = (elapsed: number) => knownInstant(iso('10'), 1_000_000, 1_000_000 + elapsed);

  it('follows the server clock while readings arrive', () => {
    expect(read(0)).toEqual({ now: local('10'), stale: false });
    expect(read(11_000)).toEqual({ now: local('10') + 10_000, stale: false });
  });

  it('stops at the last reading once it is too old', () => {
    expect(read(60_000)).toEqual({ now: local('10'), stale: true });
  });

  it('does not trust a browser clock before the first reading', () => {
    expect(knownInstant(iso('10'), null, 5e12)).toEqual({ now: local('10'), stale: false });
  });
});

describe('newEvents', () => {
  it('returns only what has appeared, and nothing on a new day', () => {
    const before = view([['check_in', '8']]);
    const after = view([['check_in', '8'], ['check_out', '9']]);
    expect(newEvents(before, after).map(({ event }) => event.type)).toEqual(['check_out']);
    expect(newEvents(before, before)).toEqual([]);
    expect(newEvents(view([], '2026-12-21'), after)).toEqual([]);
  });
});
