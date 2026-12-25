import { formatDateTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/types';
import type { WitnessCopy } from './copy';

export interface WitnessDisplay {
  t: WitnessCopy;
  locale: Locale;
  timezone: string;
}

/** Date and time of the company, in the language of the page. */
export function showDate(iso: string, display: WitnessDisplay): string {
  return formatDateTime(iso, display.timezone, display.locale);
}
