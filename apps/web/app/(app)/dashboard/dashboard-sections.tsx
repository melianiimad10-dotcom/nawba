import type { AttendanceDashboard } from '@nawba/shared';
import { AttendanceDonut } from '@/components/attendance-donut';
import { AttendanceTable } from '@/components/attendance-table';
import { HoursTrendChart } from '@/components/hours-trend-chart';
import { KpiCard } from '@/components/kpi-card';
import {
  BarChart3,
  CalendarCheck2,
  Users,
} from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatMinutes, statusTones } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/messages';

/** Day totals that the four answers and the timeline do not give. */
export function DashboardKpiGrid({
  dashboard,
  messages,
}: {
  dashboard: AttendanceDashboard;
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
        label={t.missingCheckout}
        value={String(dashboard.missingCheckout)}
        numericValue={dashboard.missingCheckout}
        hint={t.missingCheckoutHint}
        tone="warning"
        icon={<CalendarCheck2 size={20} aria-hidden="true" />}
        index={1}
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
        index={2}
      />
    </section>
  );
}

/** The daily log, then the charts folded under a line that names them. */
export function DashboardDataPanels({
  dashboard,
  rate,
  trendPoints,
  timezone,
  chartsLabel,
  messages,
}: {
  dashboard: AttendanceDashboard;
  rate: number;
  trendPoints: Array<{ label: string; minutes: number }>;
  timezone: string;
  chartsLabel: string;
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
      <Panel id="attendance-log">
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
      <details className="day-charts">
        <summary>{chartsLabel}</summary>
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
      </details>
    </>
  );
}
