import {
  addRotaDays,
  ALERT_MAX_DAYS,
  ALERT_SEVERITIES,
  alertPeriodSchema,
  type AlertDto,
  type AlertPeriod,
  type AlertRecordDto,
  type AlertReviewDto,
  type AlertSeverity,
  type MyAlertDto,
} from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { AlertsCopy } from './copy';

const intlLocale = (locale: Locale) => (locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale);

/** The period of the address, or the last 31 days when it is missing or wrong. */
export function readPeriod(query: { from?: string; to?: string }, today: string): AlertPeriod {
  const parsed = alertPeriodSchema.safeParse({ from: query.from, to: query.to });
  return parsed.success
    ? parsed.data
    : { from: addRotaDays(today, 1 - ALERT_MAX_DAYS), to: today };
}

/** Severity by severity, in the order to read them. Empty groups are left out. */
export function groupAlerts(alerts: AlertDto[]): { severity: AlertSeverity; alerts: AlertDto[] }[] {
  return ALERT_SEVERITIES.map((severity) => ({
    severity,
    alerts: alerts.filter((alert) => alert.severity === severity),
  })).filter((group) => group.alerts.length > 0);
}

export function showTime(at: number | string, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(at));
}

export function showDay(at: number | string, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(new Date(at));
}

/** One sentence, made only of the figures the rule counted. */
export function sentenceOf(
  { rule, facts }: Pick<AlertDto, 'rule' | 'facts'>,
  locale: Locale,
  timeZone: string,
  t: AlertsCopy,
): string {
  const { from, to, times = 1, ...figures } = facts;
  const sentence = fill(t.sentences[rule], {
    ...figures,
    ...(from === undefined ? {} : { from: showTime(from, locale, timeZone) }),
    ...(to === undefined ? {} : { to: showTime(to, locale, timeZone) }),
  });
  return times > 1 ? `${sentence} ${fill(t.repeated, { times })}` : sentence;
}

/** What happened, how it was recorded, where and by whom. */
export function recordDetails(record: AlertRecordDto, t: AlertsCopy): string[] {
  const typed = record.typedByName ? fill(t.typedBy, { name: record.typedByName }) : t.typed;
  return [
    t.types[record.what] ?? record.what,
    record.source ? (t.sources[record.source] ?? record.source) : '',
    record.typed ? typed : '',
    record.branchName ?? '',
  ].filter(Boolean);
}

export function conclusionOf(
  review: AlertReviewDto,
  locale: Locale,
  timeZone: string,
  t: AlertsCopy,
): string {
  const values = { verdict: t.verdict[review.verdict], date: showDay(review.at, locale, timeZone) };
  return review.byName
    ? fill(t.concludedBy, { ...values, name: review.byName })
    : fill(t.concluded, values);
}

export const isForManager = (alert: AlertDto | MyAlertDto): alert is AlertDto => 'people' in alert;
