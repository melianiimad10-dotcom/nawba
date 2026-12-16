import type { AttendanceDashboard } from '@nawba/shared';
import Link from 'next/link';
import { AttendanceDonut } from '@/components/attendance-donut';
import { AttendanceTable } from '@/components/attendance-table';
import { HoursTrendChart } from '@/components/hours-trend-chart';
import { KpiCard } from '@/components/kpi-card';
import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  Check,
  Clock3,
  Users,
} from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatMinutes, statusTones } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/messages';

export interface ApprovalCounts {
  corrections: number;
  leave: number;
  overtime: number;
}

/** Renders the six primary attendance KPI cards on the manager dashboard. */
export function DashboardKpiGrid({
  dashboard,
  rate,
  messages,
}: {
  dashboard: AttendanceDashboard;
  rate: number;
  messages: Messages;
}) {
  const t = messages.dashboard;
  return (
    <section className="kpi-grid" aria-label={t.title}>
      <KpiCard
        label={t.totalEmployees}
        value={String(dashboard.totalEmployees)}
        numericValue={dashboard.totalEmployees}
        hint={t.scopeHint}
        tone="neutral"
        icon={<Users size={20} aria-hidden="true" />}
        index={0}
      />
      <KpiCard
        label={t.present}
        value={String(dashboard.present)}
        numericValue={dashboard.present}
        hint={interpolate(t.presentHint, { percent: rate })}
        tone="success"
        icon={<Check size={20} aria-hidden="true" />}
        index={1}
      />
      <KpiCard
        label={t.late}
        value={String(dashboard.late)}
        numericValue={dashboard.late}
        hint={t.lateHint}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
        index={2}
      />
      <KpiCard
        label={t.absent}
        value={String(dashboard.absent)}
        numericValue={dashboard.absent}
        hint={t.absentHint}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
        index={3}
      />
      <KpiCard
        label={t.missingCheckout}
        value={String(dashboard.missingCheckout)}
        numericValue={dashboard.missingCheckout}
        hint={t.missingCheckoutHint}
        tone="warning"
        icon={<CalendarCheck2 size={20} aria-hidden="true" />}
        index={4}
      />
      <KpiCard
        label={t.workedHours}
        value={formatMinutes(dashboard.totalWorkedMinutes, messages.common)}
        numericValue={dashboard.totalWorkedMinutes}
        format="duration"
        hourShort={messages.common.hourShort}
        minuteShort={messages.common.minuteShort}
        hint={t.workedHoursHint}
        tone="neutral"
        icon={<BarChart3 size={20} aria-hidden="true" />}
        index={5}
      />
    </section>
  );
}

/** Displays pending correction, leave, and overtime counts with quick links. */
export function DashboardApprovalsPanel({
  approvals,
  messages,
}: {
  approvals: ApprovalCounts;
  messages: Messages;
}) {
  return (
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
  );
}

/** Renders the status breakdown donut, 7-day trend chart, and daily log table. */
export function DashboardDataPanels({
  dashboard,
  rate,
  trendPoints,
  timezone,
  messages,
}: {
  dashboard: AttendanceDashboard;
  rate: number;
  trendPoints: Array<{ label: string; minutes: number }>;
  timezone: string;
  messages: Messages;
}) {
  const t = messages.dashboard;
  const statusData = (
    Object.keys(statusTones) as Array<keyof typeof statusTones>
  ).map((status) => ({
    label: messages.status[status],
    value: dashboard.rows.filter((row) => row.status === status).length,
    tone: statusTones[status],
  }));

  return (
    <>
      <section className="dashboard-charts">
        <Panel className="dashboard-chart-panel">
          <PanelHeader title={t.statusChart} description={t.statusChartHint} />
          <AttendanceDonut
            items={statusData}
            title={t.statusChart}
            centerValue={`${rate}%`}
            centerLabel={t.attendanceRate}
          />
        </Panel>
        <Panel className="dashboard-chart-panel">
          <PanelHeader title={t.hoursChart} description={t.hoursChartHint} />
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
              {interpolate(t.employeeCount, { count: dashboard.rows.length })}
            </Badge>
          }
        />
        <AttendanceTable rows={dashboard.rows} timeZone={timezone} />
      </Panel>
    </>
  );
}
