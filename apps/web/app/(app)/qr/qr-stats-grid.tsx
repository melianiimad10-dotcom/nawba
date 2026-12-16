import type { QrCodeDto } from '@nawba/shared';
import {
  AlertCircle,
  Clock3,
  QrCode,
  ScanLine,
} from '@/components/icons';
import { StatCard } from '@/components/ui/stat-card';
import type { Messages } from '@/lib/i18n/types';

/** Renders summary stat cards for active, disabled, and expiring branch QR codes. */
export function QrStatsGrid({
  codes,
  totalScans,
  messages,
}: {
  codes: QrCodeDto[];
  totalScans: number;
  messages: Messages;
}) {
  const t = messages.qr;
  const now = Date.now();
  const activeCodes = codes.filter((c) => c.status === 'active').length;
  const disabledCodes = codes.filter((c) => c.status === 'disabled').length;
  const expiringSoon = codes.filter((c) => {
    if (c.status !== 'active' || !c.tokenExpiresAt) return false;
    const expires = new Date(c.tokenExpiresAt).getTime();
    return expires > now && expires - now <= 60 * 60 * 1000;
  }).length;

  return (
    <section className="qr-stats" aria-label={t.title}>
      <StatCard
        label={t.activeCodes}
        value={activeCodes}
        tone="brand"
        icon={<QrCode size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.disabledCodes}
        value={disabledCodes}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.expiringSoon}
        value={expiringSoon}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.totalScans}
        value={totalScans}
        tone="neutral"
        icon={<ScanLine size={20} aria-hidden="true" />}
      />
    </section>
  );
}
