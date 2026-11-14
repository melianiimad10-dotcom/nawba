import type { PayslipRecord } from '@workforce/shared';
import type { Locale } from '@/lib/i18n/locales';
import { Panel, PanelHeader, PanelBody } from '@/components/ui/panel';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { payrollCopy } from './copy';

export type HistorySlip = Pick<PayslipRecord, 'id' | 'month' | 'snapshot' | 'reference' | 'status'> & { paidAt: string | null };

export function PaymentHistory({ slips, locale }: { slips: HistorySlip[]; locale: Locale }) {
  const t = payrollCopy[locale];
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'DZD' });
  const money = (centimes: number) => currency.format(centimes / 100);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Africa/Algiers' });
  return <Panel>
    <PanelHeader title={t.history} />
    {!slips.length ? <EmptyState title={t.noPayments} /> : <PanelBody>
      {slips.map((slip, index) => {
        const s = slip.snapshot;
        const total = s.cnas + s.irg + s.advance + s.absence;
        return <details key={slip.id} open={index === 0}>
          <summary><bdi>{slip.month}</bdi> · {t.net} <strong>{money(s.net)}</strong> · <Badge tone={slip.status === 'paid' ? 'success' : 'warning'}>{slip.status === 'paid' ? t.paid : t.due}</Badge></summary>
          <dl className="me-today-grid">
            {(['base', 'bonus', 'overtime', 'absence', 'gross', 'cnas', 'irg', 'advance'] as const).map(key =>
              <div className="me-metric" key={key}><dt>{t[key]}</dt><dd>{money(s[key])}</dd></div>)}
            <div className="me-metric"><dt>{t.deducted}</dt><dd>{money(total)}</dd></div>
            <div className="me-metric"><dt>{t.net}</dt><dd>{money(s.net)}</dd></div>
            {slip.paidAt && <div className="me-metric"><dt>{t.paidAt}</dt><dd>{date.format(new Date(slip.paidAt))}</dd></div>}
            {slip.reference && <div className="me-metric"><dt>{t.reference}</dt><dd><bdi>{slip.reference}</bdi></dd></div>}
          </dl>
        </details>;
      })}
    </PanelBody>}
  </Panel>;
}
