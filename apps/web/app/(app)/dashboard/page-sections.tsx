import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  Check,
  Clock3,
  Users,
} from '@/components/icons';
import { KpiCard } from '@/components/kpi-card';
import { apiFetch } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/messages';
import type { AttendanceDashboard } from '@workforce/shared';

export interface ApprovalCounts {
  corrections: number;
  leave: number;
  overtime: number;
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export async function loadApprovalCounts(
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

export /** Dashboard Metrics: presentation separated from page state and data loading. */
function DashboardMetrics({
  t,
  dashboard,
  rate,
  messages,
}: {
  t: Messages['dashboard'];
  dashboard: AttendanceDashboard;
  rate: number;
  messages: Messages;
}) {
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
        hint={interpolate(t.presentHint, {
          percent: rate,
        })}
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

export function attendanceRate(dashboard: AttendanceDashboard): number {
  const working = dashboard.totalEmployees - dashboard.off;
  if (working <= 0) return 0;
  return Math.round((dashboard.present / working) * 100);
}
