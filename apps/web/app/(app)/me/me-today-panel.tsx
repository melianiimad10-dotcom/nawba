import type { MyAttendanceDayDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatMinutes, formatTime, statusTones } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { nowAnswer, nowQuestion } from './me-now';
import { MeNowAnswer } from './me-now-answer';
import { SelfAttendanceActions } from './self-attendance-actions';
import './me-now.css';

/** One answer, one main button, then the times of the day. */
export function MeTodayPanel({
  today,
  timezone,
  locale,
  messages,
  owner,
}: {
  today: MyAttendanceDayDto | null;
  timezone: string;
  locale: Locale;
  messages: Messages;
  owner: { userId: string; employeeId: string; organizationId: string };
}) {
  const t = messages.me;
  return (
    <Panel className="me-today">
      <PanelHeader
        title={nowQuestion(locale)}
        actions={
          today && (
            <Badge tone={statusTones[today.status]} dot>
              {messages.status[today.status]}
            </Badge>
          )
        }
      />
      {today ? (
        <>
          <MeNowAnswer
            answer={nowAnswer(today, locale, (iso) => formatTime(iso, timezone, locale))}
            date={today.date}
            owner={owner}
            timezone={timezone}
            locale={locale}
          />
          <SelfAttendanceActions today={today} owner={owner} />
          <dl className="me-today-grid">
            <div className="me-metric">
              <dt>{t.checkIn}</dt>
              <dd>{formatTime(today.checkInAt, timezone, locale)}</dd>
            </div>
            <div className="me-metric">
              <dt>{t.checkOut}</dt>
              <dd>{formatTime(today.checkOutAt, timezone, locale)}</dd>
            </div>
            <div className="me-metric">
              <dt>{t.worked}</dt>
              <dd>{formatMinutes(today.workedMinutes, messages.common)}</dd>
            </div>
            <div className="me-metric">
              <dt>{t.late}</dt>
              <dd>{formatMinutes(today.lateMinutes, messages.common)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="alert alert-danger" role="alert">
          {messages.errors.generic}
        </p>
      )}
    </Panel>
  );
}
