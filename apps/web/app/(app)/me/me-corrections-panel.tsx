import type { CorrectionRequestDto, PagedResult } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { CorrectionRequestForm } from './correction-request-form';
import { punchLabels, requestStatusLabel, requestStatusTone } from './me-panel-helpers';

/** The employee's own correction requests, with the answers. */
export function MeCorrectionsPanel({
  corrections,
  timezone,
  locale,
  messages,
}: {
  corrections: PagedResult<CorrectionRequestDto>;
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.me;
  const labels = punchLabels(t);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
  return (
    <Panel>
      <PanelHeader
        title={t.correctionsTitle}
        description={t.correctionsHint}
        actions={
          <div className="me-panel-actions">
            <Badge tone="neutral">{corrections.total}</Badge>
            <CorrectionRequestForm today={today} timezone={timezone} />
          </div>
        }
      />
      {corrections.items.length === 0 ? (
        <EmptyState title={t.noCorrections} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.correctionsTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.correctionType}</th>
                <th scope="col">{t.date}</th>
                <th scope="col">{t.status}</th>
                <th scope="col">{t.reason}</th>
                <th scope="col">{t.correctionNote}</th>
              </tr>
            </thead>
            <tbody>
              {corrections.items.map((request) => (
                <tr key={request.id}>
                  <td>{labels[request.type]}</td>
                  <td>{formatDateTime(request.occurredAt, timezone, locale)}</td>
                  <td>
                    <Badge tone={requestStatusTone(request.status)} dot>
                      {requestStatusLabel(request.status, t)}
                    </Badge>
                  </td>
                  <td>{request.reason}</td>
                  <td>{request.decisionNote ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
