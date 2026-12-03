import { AttendanceDonut } from '@/components/attendance-donut';
import { AttendanceTable } from '@/components/attendance-table';
import { HoursTrendChart } from '@/components/hours-trend-chart';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { WorkdayHeader } from '@/components/workday-header';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canApproveRequests, isEmployeeOnly } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import type { AttendanceDashboard, AttendanceReport } from '@workforce/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DatePicker } from './date-picker';
import {
  DashboardMetrics,
  addDays,
  attendanceRate,
  loadApprovalCounts,
} from './page-sections';
import { RefreshButton } from './refresh-button';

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
  const params = await searchParams;
  const date = params.date;
  const query = date ? `?date=${encodeURIComponent(date)}` : '';

  const [dashboard, approvals] = await Promise.all([
    apiFetch<AttendanceDashboard>(
      `/api/attendance/dashboard${query}`,
      {},
      token,
    ).catch(() => null),
    canApproveRequests(user)
      ? loadApprovalCounts(token)
      : Promise.resolve(null),
  ]);

  const error = dashboard ? null : t.error;

  let trendPoints: Array<{ label: string; minutes: number }> = [];

  if (dashboard) {
    const from = addDays(dashboard.date, -6);
    const report = await apiFetch<AttendanceReport>(
      `/api/reports/attendance?from=${from}&to=${dashboard.date}`,
      {},
      token,
    ).catch(() => null);

    if (report) {
      const dateFormatter = new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        timeZone: user.timezone,
      });
      const minutesByDate = new Map<string, number>();

      for (const row of report.rows) {
        minutesByDate.set(
          row.date,
          (minutesByDate.get(row.date) ?? 0) + row.workedMinutes,
        );
      }

      trendPoints = Array.from({ length: 7 }, (_, index) => {
        const day = addDays(from, index);
        return {
          label: dateFormatter.format(new Date(`${day}T12:00:00.000Z`)),
          minutes: minutesByDate.get(day) ?? 0,
        };
      });
    }
  }

  const statusData = dashboard
    ? [
        {
          label: t.present,
          value: dashboard.present,
          tone: 'success' as const,
        },
        {
          label: t.late,
          value: dashboard.late,
          tone: 'warning' as const,
        },
        {
          label: t.absent,
          value: dashboard.absent,
          tone: 'danger' as const,
        },
        {
          label: t.missingCheckout,
          value: dashboard.missingCheckout,
          tone: 'warning' as const,
        },
        {
          label: messages.status.off,
          value: dashboard.off,
          tone: 'neutral' as const,
        },
      ]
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

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}

      {dashboard ? (
        <>
          {
            <DashboardMetrics
              t={t}
              dashboard={dashboard}
              rate={rate}
              messages={messages}
            />
          }

          {approvals && approvalTotal > 0 ? (
            <Panel className="dashboard-approvals-panel">
              <PanelHeader
                title={messages.requests.title}
                description={messages.requests.subtitle}
                actions={
                  <ButtonLink href="/requests" variant="secondary" size="sm">
                    {messages.requests.title}
                  </ButtonLink>
                }
              />
              <div className="dashboard-approvals">
                <Link className="dashboard-approval-card" href="/requests">
                  <span>{messages.requests.corrections}</span>
                  <strong>{approvals.corrections}</strong>
                </Link>
                <Link className="dashboard-approval-card" href="/requests">
                  <span>{messages.requests.leave}</span>
                  <strong>{approvals.leave}</strong>
                </Link>
                <Link className="dashboard-approval-card" href="/requests">
                  <span>{messages.requests.overtime}</span>
                  <strong>{approvals.overtime}</strong>
                </Link>
              </div>
            </Panel>
          ) : null}

          <section className="dashboard-charts">
            <Panel className="dashboard-chart-panel">
              <PanelHeader
                title={t.statusChart}
                description={t.statusChartHint}
              />
              <AttendanceDonut
                items={statusData}
                title={t.statusChart}
                centerValue={`${rate}%`}
                centerLabel={t.attendanceRate}
              />
            </Panel>

            <Panel className="dashboard-chart-panel">
              <PanelHeader
                title={t.hoursChart}
                description={t.hoursChartHint}
              />
              <HoursTrendChart
                points={trendPoints}
                title={t.hoursChart}
                emptyLabel={t.chartEmpty}
                hourShort={messages.common.hourShort}
                minuteShort={messages.common.minuteShort}
              />
            </Panel>
          </section>

          <Panel>
            <PanelHeader
              title={t.attendanceLog}
              description={t.attendanceLogHint}
              actions={
                <Badge tone="neutral">
                  {interpolate(t.employeeCount, {
                    count: dashboard.rows.length,
                  })}
                </Badge>
              }
            />
            <AttendanceTable rows={dashboard.rows} timeZone={user.timezone} />
          </Panel>
        </>
      ) : null}
    </div>
  );
}
