import type { PresenceTimeline } from '@nawba/shared';
import type { Figures } from '@/app/(app)/dashboard/presence/model';
import { coverageTone, listEvents } from './control';

const figures = (onSite: number, expected: number) => ({ onSite, expected }) as Figures;

describe('control centre figures', () => {
  it('rates staffing against the people expected at this hour', () => {
    expect(coverageTone(figures(4, 5))).toBe('good');
    expect(coverageTone(figures(5, 10))).toBe('warn');
    expect(coverageTone(figures(1, 5))).toBe('bad');
    expect(coverageTone(figures(0, 0))).toBe('idle');
  });

  it('lists the events of the day, newest first, without last night', () => {
    const event = (id: string, occurredAt: string) => ({ id, type: 'check_in', source: 'qr', occurredAt });
    const day = {
      dayStart: '2026-12-21T23:00:00.000Z',
      rows: [
        { employeeName: 'A', events: [event('night', '2026-12-21T22:00:00.000Z'), event('first', '2026-12-22T07:00:00.000Z')] },
        { employeeName: 'B', events: [event('last', '2026-12-22T08:00:00.000Z')] },
      ],
    } as unknown as PresenceTimeline;
    expect(listEvents(day).map(({ id, row }) => [id, row.employeeName])).toEqual([
      ['last', 'B'],
      ['first', 'A'],
    ]);
  });
});
