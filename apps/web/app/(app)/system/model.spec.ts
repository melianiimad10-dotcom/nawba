import type { SystemStatusDto } from '@nawba/shared';
import { chartPoints, formatBytes, formatDuration, overallTone } from './model';

const status = (
  database: 'up' | 'down',
  video: 'up' | 'down' | 'off',
  backup: boolean | null,
) =>
  ({
    database: { state: database },
    video: { state: video },
    backup: backup === null ? null : { ok: backup },
  }) as SystemStatusDto;

describe('system model', () => {
  it.each([
    [status('up', 'up', true), 'good'],
    [status('up', 'off', true), 'good'],
    [status('up', 'down', true), 'warn'],
    [status('up', 'up', false), 'warn'],
    [status('up', 'up', null), 'warn'],
    [status('down', 'up', true), 'bad'],
    [null, 'bad'],
  ])('grades case %#', (value, tone) => {
    expect(overallTone(value)).toBe(tone);
  });

  it('formats sizes and durations', () => {
    expect(formatBytes(0, 'en')).toBe('0 byte');
    expect(formatBytes(1536, 'en')).toBe('1.5 kB');
    expect(formatDuration(30, 'en')).toBe('0 min');
    expect(formatDuration(90_000, 'en')).toBe('1 day 1 hr');
  });

  it('scales the chart to its highest value', () => {
    expect(chartPoints([0, 2, 4], 100, 50)).toBe('0.0,50.0 50.0,25.0 100.0,0.0');
  });
});
