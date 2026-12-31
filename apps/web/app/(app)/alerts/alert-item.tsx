import type { AlertDto, AlertPeriod, MyAlertDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { AlertsCopy } from './copy';
import {
  conclusionOf,
  isForManager,
  recordDetails,
  sentenceOf,
  showDay,
  showTime,
} from './model';
import { ReviewForm } from './review-form';

export interface AlertContext {
  period: AlertPeriod;
  timezone: string;
  locale: Locale;
  t: AlertsCopy;
}

function Records({ alert, timezone, locale, t }: AlertContext & { alert: AlertDto | MyAlertDto }) {
  const { records, recordCount } = alert;
  return (
    <details>
      <summary>{fill(t.records, { n: recordCount })}</summary>
      {records.length < recordCount ? (
        <p>{fill(t.recordsLast, { n: records.length, total: recordCount })}</p>
      ) : null}
      <ul className="alert-records">
        {records.map((record) => (
          <li key={record.id}>
            <time dateTime={record.at}>
              {showDay(record.at, locale, timezone)} <bdi>{showTime(record.at, locale, timezone)}</bdi>
            </time>
            <span>
              {record.personName ? (
                <strong>
                  <bdi>{record.personName}</bdi>
                </strong>
              ) : null}
              {recordDetails(record, t).map((detail) => (
                <span key={detail} className="alert-detail">
                  <bdi>{detail}</bdi>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Conclusion({ alert, timezone, locale, t }: AlertContext & { alert: AlertDto | MyAlertDto }) {
  const { review } = alert;
  if (!review) return null;
  return (
    <div className="alert-conclusion">
      <strong>{conclusionOf(review, locale, timezone, t)}</strong>
      <p>
        <bdi>{review.note}</bdi>
      </p>
      {review.newRecords > 0 ? <p>{fill(t.newRecords, { n: review.newRecords })}</p> : null}
    </div>
  );
}

/** One question: the facts, what to check, the records and the conclusion. */
export function AlertItem({
  alert,
  ...context
}: AlertContext & { alert: AlertDto | MyAlertDto }) {
  const { period, timezone, locale, t } = context;
  const { review } = alert;
  const forManager = isForManager(alert);
  return (
    <li className="alert-item">
      <div className="alert-head">
        <div>
          <h3>{t.rules[alert.rule]}</h3>
          <p>{showDay(alert.lastAt, locale, timezone)}</p>
        </div>
        <Badge tone={review ? 'success' : 'neutral'}>
          {review ? t.verdict[review.verdict] : t.waiting}
        </Badge>
      </div>
      <p className="alert-sentence">{sentenceOf(alert, locale, timezone, t)}</p>
      {forManager ? (
        <p className="alert-people">
          <strong>{t.people}</strong>
          {alert.people.map((name, index) => (
            <bdi key={`${name}-${index}`}>{name}</bdi>
          ))}
        </p>
      ) : alert.others > 0 ? (
        <p className="alert-people">{fill(t.others, { n: alert.others })}</p>
      ) : null}
      <div>
        <h4>{t.explanations}</h4>
        <ul className="alert-checks">
          {t.checks[alert.rule].map((check) => (
            <li key={check}>{check}</li>
          ))}
        </ul>
      </div>
      <Records alert={alert} {...context} />
      <Conclusion alert={alert} {...context} />
      {forManager && !review ? (
        alert.blocked ? (
          <p className="alert-blocked">{t.blocked[alert.blocked]}</p>
        ) : (
          <ReviewForm alertKey={alert.key} period={period} t={t} />
        )
      ) : null}
    </li>
  );
}
