import { ledgerCopy } from './copy';
import { formatChange } from './format-change';

const display = {
  locale: 'en',
  timeZone: 'Africa/Algiers',
  t: ledgerCopy.en,
} as const;
const id = '11111111-2222-4333-8444-555555555555';

describe('formatChange', () => {
  it('shows only the time when the day is the same, in the given zone', () => {
    const change = {
      field: 'occurredAt',
      recorded: '2026-12-20T07:02:00.000Z',
      current: '2026-12-20T07:45:00.000Z',
    };
    expect(formatChange(change, display)).toEqual({
      label: 'Event time',
      values: { recorded: '08:02', current: '08:45' },
    });
  });

  it('adds the date when the day differs in the given zone', () => {
    const { values } = formatChange(
      {
        field: 'occurredAt',
        recorded: '2026-12-20T22:30:00.000Z',
        current: '2026-12-20T23:30:00.000Z',
      },
      display,
    );
    expect(values?.recorded).toContain('Dec 20');
    expect(values?.current).toContain('Dec 21');
  });

  it.each([
    ['2026-12-20T07:02:01.000Z', '2026-12-20T07:02:59.000Z'],
    ['2026-12-20T07:02:01.001Z', '2026-12-20T07:02:01.002Z'],
    ['2025-12-20T07:02:00.000Z', '2026-12-20T07:02:00.000Z'],
    ['not a date', '2026-12-20T07:02:00.000Z'],
  ])('never shows two different instants alike: %s', (recorded, current) => {
    for (const locale of ['ar', 'fr', 'en'] as const) {
      const { values } = formatChange(
        { field: 'createdAt', recorded, current },
        { ...display, locale },
      );
      expect(values?.recorded).not.toBe(values?.current);
    }
  });

  it('hides digests and shortens identifiers', () => {
    const digest = 'a'.repeat(64);
    expect(
      formatChange(
        { field: 'reason', recorded: '-', current: digest },
        display,
      ),
    ).toEqual({ label: 'Reason', values: null });
    expect(
      formatChange(
        { field: 'createdByUserId', recorded: id, current: '-' },
        display,
      ).values,
    ).toEqual({ recorded: '11111111', current: 'none' });
  });

  it('localizes event types', () => {
    expect(
      formatChange(
        { field: 'type', recorded: 'check_in', current: 'check_out' },
        { ...display, t: ledgerCopy.fr },
      ).values,
    ).toEqual({ recorded: 'Entrée', current: 'Sortie' });
  });
});
