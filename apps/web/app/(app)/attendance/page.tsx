import type {
  AttendanceDashboard,
  EmployeeListItem,
  EmployeeListResponse,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { AttendanceTable } from '@/components/attendance-table';
import {
  AlertCircle,
  CalendarCheck2,
  Check,
  Clock3,
} from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { StatCard } from '@/components/ui/stat-card';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import type { Messages } from '@/lib/i18n/types';
import { canManageAttendance, ownRecordToAvoid } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { HolidayNote } from '../holidays/holiday-note';
import { AttendanceActions } from './attendance-actions';

async function loadAttendanceData(
  token: string | undefined,
  errorLabel: string,
) {
  try {
    const [dashboardResult, employeeResult] = await Promise.all([
      apiFetch<AttendanceDashboard>('/api/attendance/dashboard', {}, token),
      apiFetch<EmployeeListResponse>(
        '/api/employees?page=1&pageSize=100',
        {},
        token,
      ),
    ]);
    return {
      dashboard: dashboardResult,
      employees: employeeResult.items,
      error: null as string | null,
    };
  } catch {
    return {
      dashboard: null,
      employees: [] as EmployeeListItem[],
      error: errorLabel,
    };
  }
}

/** Daily attendance stat cards for managers. */
function AttendanceStats({
  dashboard,
  messages,
}: {
  dashboard: AttendanceDashboard;
  messages: Messages;
}) {
  return (
    <section className="attendance-stats" aria-label={messages.attendance.title}>
      <StatCard
        label={messages.dashboard.present}
        value={dashboard.present}
        tone="success"
        icon={<Check size={20} aria-hidden="true" />}
      />
      <StatCard
        label={messages.dashboard.late}
        value={dashboard.late}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={messages.dashboard.absent}
        value={dashboard.absent}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
      />
      <StatCard
        label={messages.dashboard.missingCheckout}
        value={dashboard.missingCheckout}
        tone="warning"
        icon={<CalendarCheck2 size={20} aria-hidden="true" />}
      />
    </section>
  );
}

/** Today's attendance log panel. */
function AttendanceLog({
  dashboard,
  employeeCount,
  timezone,
  t,
}: {
  dashboard: AttendanceDashboard;
  employeeCount: string | null;
  timezone: string;
  t: Messages['attendance'];
}) {
  return (
    <Panel>
      <PanelHeader
        title={t.todayLog}
        description={t.todayLogHint}
        actions={<Badge tone="neutral">{employeeCount}</Badge>}
      />
      <AttendanceTable rows={dashboard.rows} timeZone={timezone} />
    </Panel>
  );
}

export default async function AttendancePage() {
  const user = await requireUser();

  if (!canManageAttendance(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.attendance;
  const { dashboard, employees, error } = await loadAttendanceData(
    token,
    t.errorLoad,
  );

  const dateLabel = dashboard
    ? formatDate(dashboard.date, user.timezone, locale)
    : t.today;
  const employeeCount = dashboard
    ? interpolate(messages.dashboard.employeeCount, {
        count: dashboard.rows.length,
      })
    : null;

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.subtitle, {
          date: dateLabel,
        })}
        meta={
          employeeCount ? (
            <Badge tone="neutral" dot>
              {employeeCount}
            </Badge>
          ) : undefined
        }
      />

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}

      {dashboard ? (
        <>
          <HolidayNote from={dashboard.date} to={dashboard.date} locale={locale} />
          <AttendanceStats dashboard={dashboard} messages={messages} />
        </>
      ) : null}

      <Panel>
        <PanelHeader title={t.newEvent} description={t.newEventHint} />
        <AttendanceActions
          employees={employees.filter(({ id }) => id !== ownRecordToAvoid(user))}
        />
      </Panel>

      {dashboard ? (
        <AttendanceLog
          dashboard={dashboard}
          employeeCount={employeeCount}
          timezone={user.timezone}
          t={t}
        />
      ) : null}
    </div>
  );
}
