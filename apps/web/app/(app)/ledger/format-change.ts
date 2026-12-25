import type { LedgerIssue } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import type { LedgerCopy } from './copy';

type Change = LedgerIssue['changes'][number];

export interface LedgerDisplay {
  locale: Locale;
  timeZone: string;
  t: LedgerCopy;
}

const TIME_FIELDS = new Set(['occurredAt', 'createdAt']);
/** Stored as digests: the text itself is unknown to the ledger. */
const HASHED_FIELDS = new Set(['deviceId', 'reason']);
/** From the shortest format to the most precise one. */
const TIME_FORMATS: Intl.DateTimeFormatOptions[] = [
  { hour: '2-digit', minute: '2-digit' },
  { dateStyle: 'medium', timeStyle: 'short' },
  { dateStyle: 'medium', timeStyle: 'medium' },
];

/** Format an instant; an unreadable value is shown as it is. */
function formatInstant(
  value: string,
  options: Intl.DateTimeFormatOptions,
  { locale, timeZone }: LedgerDisplay,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const intl = locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale;
  return new Intl.DateTimeFormat(intl, {
    ...options,
    hourCycle: 'h23',
    timeZone,
  }).format(date);
}

/** Use the shortest format in which two instants can be told apart. */
function formatInstants(change: Change, display: LedgerDisplay) {
  const day = (value: string) =>
    formatInstant(value, { dateStyle: 'short' }, display);
  const sameDay = day(change.recorded) === day(change.current);
  for (const options of sameDay ? TIME_FORMATS : TIME_FORMATS.slice(1)) {
    const recorded = formatInstant(change.recorded, options, display);
    const current = formatInstant(change.current, options, display);
    if (recorded !== current) return { recorded, current };
  }
  return { recorded: change.recorded, current: change.current };
}

function formatValue(field: string, value: string, t: LedgerCopy): string {
  if (value === '-') return t.none;
  if (field === 'type') return t.types[value] ?? value;
  if (field === 'source') return t.sources[value] ?? value;
  // Identifiers mean little to a reader; their start is enough to compare.
  return field.endsWith('Id') ? value.slice(0, 8) : value;
}

/** Turn a raw ledger difference into a label and readable values. */
export function formatChange(change: Change, display: LedgerDisplay) {
  const { field, recorded, current } = change;
  const label = display.t.fields[field] ?? field;
  if (HASHED_FIELDS.has(field)) return { label, values: null };
  if (TIME_FIELDS.has(field)) {
    return { label, values: formatInstants(change, display) };
  }
  return {
    label,
    values: {
      recorded: formatValue(field, recorded, display.t),
      current: formatValue(field, current, display.t),
    },
  };
}
