import type { AttendanceDashboard, AttendanceReport } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { WorkdayHeader } from '@/components/workday-header';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canApproveRequests, isEmployeeOnly } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import {
  type ApprovalCounts,
  DashboardApprovalsPanel,
  DashboardDataPanels,
  DashboardKpiGrid,
} from './dashboard-sections';
import { DatePicker } from './date-picker';
import { RefreshButton } from './refresh-button';

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

async function loadApprovalCounts(
  token: string | undefined,
): Promise<ApprovalCounts> {
  const [corrections, leave, overtime] = await Promise.all([
    apiFetch<{ total: number }>(
      '/api/attendance/corrections?status=pending&pageSize=1',
      {},
      token,
    ).catch(() => ({ total: 0 })),
    apiFetch<{ total: number }>(
      '/api/leave/requests?status=pending&pageSize=1',
      {},
      token,
    ).catch(() => ({ total: 0 })),
    apiFetch<{ total: number }>(
      '/api/overtime/requests?status=pending&pageSize=1',
      {},
      token,
    ).catch(() => ({ total: 0 })),
  ]);
  return {
    corrections: corrections.total,
    leave: leave.total,
    overtime: overtime.total,
  };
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
    minutesByDate.set(
      row.date,
      (minutesByDate.get(row.date) ?? 0) + row.workedMinutes,
    );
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
    dashboard.rows.filter((row) => row.status === 'on_leave').length;
  if (working <= 0) return 0;
  return Math.round((dashboard.present / working) * 100);
}

/** Manager and administrator operational dashboard displaying attendance KPIs and charts. */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireUser();
  if (isEmployeeOnly(user)) {
    redirect('/me');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.dashboard;
  const date = (await searchParams).date;
  const query = date ? `?date=${encodeURIComponent(date)}` : '';

  const [dashboard, approvals] = await Promise.all([
    apiFetch<AttendanceDashboard>(
      `/api/attendance/dashboard${query}`,
      {},
      token,
    ).catch(() => null),
    canApproveRequests(user) ? loadApprovalCounts(token) : Promise.resolve(null),
  ]);

  const trendPoints = dashboard
    ? await loadTrendPoints(dashboard.date, user.timezone, locale, token)
    : [];
  const rate = dashboard ? attendanceRate(dashboard) : 0;
  const approvalTotal = approvals
    ? approvals.corrections + approvals.leave + approvals.overtime
    : 0;

  return (
    <div className="stack dashboard-page">
      <WorkdayHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.welcome, { name: user.fullName })}
        meta={
          dashboard
            ? formatDate(dashboard.date, user.timezone, locale)
            : t.dateUnavailable
        }
        date={dashboard?.date}
        locale={locale}
        actions={
          <>
            <DatePicker value={dashboard?.date ?? date ?? ''} />
            <RefreshButton />
          </>
        }
      />
      {!dashboard ? (
        <div className="alert alert-danger" role="alert">
          {t.error}
        </div>
      ) : (
        <>
          <DashboardKpiGrid
            dashboard={dashboard}
            rate={rate}
            messages={messages}
          />
          {approvals && approvalTotal > 0 ? (
            <DashboardApprovalsPanel approvals={approvals} messages={messages} />
          ) : null}
          <DashboardDataPanels
            dashboard={dashboard}
            rate={rate}
            trendPoints={trendPoints}
            timezone={user.timezone}
            messages={messages}
          />
        </>
      )}
    </div>
  );
}
