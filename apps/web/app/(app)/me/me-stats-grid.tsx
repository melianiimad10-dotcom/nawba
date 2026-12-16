import type { MyAttendanceStatsDto } from '@nawba/shared';
import {
  AlertCircle,
  BarChart3,
  Check,
  Clock3,
} from '@/components/icons';
import { StatCard } from '@/components/ui/stat-card';
import type { Messages } from '@/lib/i18n/types';
import { formatDuration } from './me-panel-helpers';

/** Displays summary attendance stat cards for the active employee. */
export function MeStatsGrid({
  stats,
  messages,
}: {
  stats: MyAttendanceStatsDto;
  messages: Messages;
}) {
  const t = messages.me;
  return (
    <section className="me-stats" aria-label={t.statsTitle}>
      <StatCard
        label={t.presentDays}
        value={stats.presentDays}
        tone="success"
        icon={<Check size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.lateDays}
        value={stats.lateDays}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.absentDays}
        value={stats.absentDays}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.totalWorked}
        value={formatDuration(stats.totalWorkedMinutes, messages.common)}
        tone="neutral"
        icon={<BarChart3 size={20} aria-hidden="true" />}
      />
    </section>
  );
}
