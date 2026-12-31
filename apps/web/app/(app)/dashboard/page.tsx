import type {
  AttendanceDashboard,
  AttendanceReport,
  AuthenticatedUser,
  PresenceTimeline as PresenceDay,
  RollCallDto,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import type { Locale, Messages } from '@/lib/i18n/types';
import {
  canApproveRequests,
  canManageAttendance,
  canViewEmployeeDirectory,
  isEmployeeOnly,
} from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { DashboardDataPanels, DashboardKpiGrid } from './dashboard-sections';
import { DatePicker } from './date-picker';
import { PresenceTimeline } from './presence/timeline';
import { RefreshButton } from './refresh-button';
import { ReadAt, TodayAnswers } from './today/answers';
import { AutoRefresh } from './today/auto-refresh';
import { todayCopy } from './today/copy';
import { NobodyYet } from './today/empty';
import { todayFacts, type ApprovalCounts } from './today/model';
import { HolidayNote } from '../holidays/holiday-note';

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

async function loadApprovalCounts(token: string | undefined): Promise<ApprovalCounts> {
  const count = (path: string) =>
    apiFetch<{ total: number }>(`${path}?status=pending&pageSize=1`, {}, token).then(
      ({ total }) => total,
      () => null,
    );
  const [corrections, leave, overtime] = await Promise.all([
    count('/api/attendance/corrections'),
    count('/api/leave/requests'),
    count('/api/overtime/requests'),
  ]);
  return { corrections, leave, overtime };
}

async function loadTrendPoints(
  endDate: string,
  timezone: string,
  locale: string,
  token: string | undefined,
): Promise<Array<{ label: string; minutes: number }>> {
  const from = addDays(endDate, -6);
  const report = await apiFetch<AttendanceReport>(
    `/api/reports/attendance?from=${from}&to=${endDate}`,
    {},
    token,
  ).catch(() => null);
  if (!report) return [];

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone: timezone,
  });
  const minutesByDate = new Map<string, number>();
  for (const row of report.rows) {
    minutesByDate.set(row.date, (minutesByDate.get(row.date) ?? 0) + row.workedMinutes);
  }
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(from, index);
    return {
      label: dateFormatter.format(new Date(`${day}T12:00:00.000Z`)),
      minutes: minutesByDate.get(day) ?? 0,
    };
  });
}

function attendanceRate(dashboard: AttendanceDashboard): number {
  const working =
    dashboard.totalEmployees -
    dashboard.off -
    dashboard.rows.filter(({ status }) => status === 'on_leave' || status === 'scheduled').length;
  if (working <= 0) return 0;
  return Math.round((dashboard.present / working) * 100);
}

/** Current calendar day where the company is. */
function companyToday(timeZone: string): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
}

/** Timeline, totals, log and charts: everything behind the four answers. */
async function DayDetail({
  dashboard,
  presence,
  user,
  token,
  locale,
  messages,
}: {
  dashboard: AttendanceDashboard;
  presence: PresenceDay | null;
  user: AuthenticatedUser;
  token: string | undefined;
  locale: Locale;
  messages: Messages;
}) {
  const words = todayCopy[locale];
  const trendPoints = await loadTrendPoints(dashboard.date, user.timezone, locale, token);
  return (
    <section className="day-detail stack" aria-labelledby="day-detail-title">
      <h2 id="day-detail-title">{words.detail}</h2>
      {presence ? (
        <PresenceTimeline
          key={presence.date}
          initial={presence}
          live={presence.date === companyToday(presence.timezone)}
          locale={locale}
          canOpen={canViewEmployeeDirectory(user)}
        />
      ) : (
        <div className="alert alert-danger" role="alert">
          {messages.dashboard.error}
        </div>
      )}
      <DashboardKpiGrid dashboard={dashboard} messages={messages} />
      <DashboardDataPanels
        dashboard={dashboard}
        rate={attendanceRate(dashboard)}
        trendPoints={trendPoints}
        timezone={user.timezone}
        chartsLabel={words.charts}
        messages={messages}
      />
    </section>
  );
}

/** Manager and administrator operational dashboard displaying attendance KPIs and charts. */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  if (isEmployeeOnly(user)) {
    redirect('/me');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.dashboard;
  const date = (await searchParams).date;
  const query = date ? `?date=${encodeURIComponent(date)}` : '';

  const [dashboard, presence, approvals, rollCall] = await loadDashboard(user, token, query);

  if (!dashboard) return <UnavailableDashboard t={t} />;
  const words = todayCopy[locale];
  const today = companyToday(user.timezone);
  const isToday = dashboard.date === today;
  const readAt = rollCall?.readAt ?? presence?.readAt;

  return (
    <div className="stack dashboard-page">
      {isToday ? <AutoRefresh /> : null}
      <PageHeader
        title={t.title}
        description={formatDate(dashboard.date, user.timezone, locale)}
        meta={isToday && readAt ? <ReadAt at={readAt} timezone={user.timezone} locale={locale} /> : undefined}
        actions={
          <>
            <DatePicker value={dashboard.date} />
            <RefreshButton />
          </>
        }
      />
      <HolidayNote from={dashboard.date} to={dashboard.date} locale={locale} />
      {dashboard.totalEmployees === 0 ? (
        <NobodyYet user={user} locale={locale} />
      ) : (
        <>
          {dashboard.date > today ? (
            <p>{words.future}</p>
          ) : (
            <TodayAnswers
              facts={todayFacts(dashboard, presence, rollCall, isToday)}
              approvals={approvals}
              phase={isToday ? 'today' : 'past'}
              date={dashboard.date}
              user={user}
              locale={locale}
              messages={messages}
            />
          )}
          <DayDetail
            dashboard={dashboard}
            presence={presence}
            user={user}
            token={token}
            locale={locale}
            messages={messages}
          />
        </>
      )}
    </div>
  );
}

function loadDashboard(
  user: AuthenticatedUser,
  token: Awaited<ReturnType<typeof getSessionToken>>,
  query: string,
) {
  return Promise.all([
    apiFetch<AttendanceDashboard>(`/api/attendance/dashboard${query}`, {}, token).catch(() => null),
    apiFetch<PresenceDay>(`/api/attendance/presence${query}`, {}, token).catch(() => null),
    canApproveRequests(user) ? loadApprovalCounts(token) : null,
    canManageAttendance(user)
      ? apiFetch<RollCallDto>(`/api/roll-call${query}`, {}, token).catch(() => null)
      : null,
  ]);
}

function UnavailableDashboard({ t }: { t: Messages['dashboard'] }) {
  return (
    <div className="stack dashboard-page">
      <PageHeader title={t.title} description={t.dateUnavailable} actions={<RefreshButton />} />
      <div className="alert alert-danger" role="alert">
        {t.error}
      </div>
    </div>
  );
}
