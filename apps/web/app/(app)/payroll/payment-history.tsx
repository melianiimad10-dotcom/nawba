import type { PayslipRecord } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { Panel, PanelHeader, PanelBody } from '@/components/ui/panel';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { payrollCopy } from './copy';
import { payrollMoney } from './format';
import { PayslipLines } from './payslip-lines';
import { VerifyPayslip } from './verify-payslip';

export type HistorySlip = Pick<
  PayslipRecord,
  'id' | 'month' | 'snapshot' | 'reference' | 'status'
> & { paidAt: string | null };

/** Issued payslips of one employee, each explained and verifiable in place. */
export function PaymentHistory({
  slips,
  locale,
}: {
  slips: HistorySlip[];
  locale: Locale;
}) {
  const t = payrollCopy[locale];
  const money = payrollMoney(locale);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'Africa/Algiers',
  });
  return (
    <Panel>
      <PanelHeader title={t.history} />
      {!slips.length ? (
        <EmptyState title={t.noPayments} />
      ) : (
        <PanelBody>
          {slips.map((slip, index) => {
            const s = slip.snapshot;
            const total = s.cnas + s.irg + s.advance + s.absence;
            return (
              <details key={slip.id} open={index === 0}>
                <summary>
                  <bdi>{slip.month}</bdi> · {t.net}{' '}
                  <strong>{money(s.net)}</strong> ·{' '}
                  <Badge tone={slip.status === 'paid' ? 'success' : 'warning'}>
                    {slip.status === 'paid' ? t.paid : t.due}
                  </Badge>
                </summary>
                <PayslipLines snapshot={s} locale={locale} />
                <VerifyPayslip snapshot={s} locale={locale} />
                <dl className="me-today-grid">
                  <div className="me-metric">
                    <dt>{t.deducted}</dt>
                    <dd>{money(total)}</dd>
                  </div>
                  <div className="me-metric">
                    <dt>{t.net}</dt>
                    <dd>{money(s.net)}</dd>
                  </div>
                  {slip.paidAt && (
                    <div className="me-metric">
                      <dt>{t.paidAt}</dt>
                      <dd>{date.format(new Date(slip.paidAt))}</dd>
                    </div>
                  )}
                  {slip.reference && (
                    <div className="me-metric">
                      <dt>{t.reference}</dt>
                      <dd>
                        <bdi>{slip.reference}</bdi>
                      </dd>
                    </div>
                  )}
                </dl>
              </details>
            );
          })}
        </PanelBody>
      )}
    </Panel>
  );
}
