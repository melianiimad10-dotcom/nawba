import type { MyAttendanceDayDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatMinutes, formatTime, statusTones } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { SelfAttendanceActions } from './self-attendance-actions';

/** Displays today's shift metrics and self-service attendance action buttons. */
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
        title={t.todayTitle}
        description={today ? t.todayHint : undefined}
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
          <SelfAttendanceActions today={today} owner={owner} />
        </>
      ) : (
        <p className="alert alert-danger" role="alert">
          {messages.errors.generic}
        </p>
      )}
    </Panel>
  );
}
