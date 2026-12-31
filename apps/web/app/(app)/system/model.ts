import type { SystemStatusDto } from '@nawba/shared';

export type Tone = 'good' | 'warn' | 'bad' | 'off';

/** Overall state: a stopped server weighs more than a late backup. */
export function overallTone(status: SystemStatusDto | null): Tone {
  if (!status || status.database.state === 'down') return 'bad';
  if (status.video.state === 'down' || !status.backup?.ok) return 'warn';
  return 'good';
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];
  const index = bytes > 0 ? Math.min(Math.floor(Math.log2(bytes) / 10), 4) : 0;
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[index],
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(bytes / 1024 ** index);
}

export function formatDuration(seconds: number, locale: string): string {
  const parts: [number, string][] = [
    [Math.floor(seconds / 86_400), 'day'],
    [Math.floor((seconds % 86_400) / 3600), 'hour'],
    [Math.floor((seconds % 3600) / 60), 'minute'],
  ];
  const first = Math.max(parts.findIndex(([value]) => value > 0), 0);
  const shown = seconds < 60 ? [parts[2]] : parts.slice(first, first + 2);
  return shown
    .map(([value, unit]) =>
      new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(value),
    )
    .join(' ');
}

/** Points of a chart line in a width × height box, highest value at the top. */
export function chartPoints(values: number[], width: number, height: number): string {
  const top = Math.max(...values, 1);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values
    .map((value, index) => `${(index * step).toFixed(1)},${(height - (value / top) * height).toFixed(1)}`)
    .join(' ');
}
