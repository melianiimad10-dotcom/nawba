import type {
  OvertimeRequestDto,
  PagedResult,
} from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { formatMinutes } from '@/lib/format';
import type { Messages } from '@/lib/i18n/types';
import {
  requestStatusLabel,
  requestStatusTone,
  type RequestStatusLabels,
} from './me-panel-helpers';
import { OvertimeRequestForm } from './overtime-request-form';

/** Renders the employee's overtime submissions and submission drawer. */
export function MeOvertimePanel({
  overtimeRequests,
  messages,
}: {
  overtimeRequests: PagedResult<OvertimeRequestDto>;
  messages: Messages;
}) {
  const t = messages.me;
  const labels: RequestStatusLabels = {
    pending: t.pending,
    approved: t.approved,
    rejected: t.rejected,
    cancelled: t.cancelled,
  };
  return (
    <Panel>
      <PanelHeader
        title={t.overtimeTitle}
        description={t.overtimeHint}
        actions={
          <div className="me-panel-actions">
            <Badge tone="neutral">{overtimeRequests.total}</Badge>
            <OvertimeRequestForm />
          </div>
        }
      />
      {overtimeRequests.items.length === 0 ? (
        <EmptyState title={t.noOvertimeRequests} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.overtimeTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.overtimeDate}</th>
                <th scope="col">{t.overtimeMinutes}</th>
                <th scope="col">{t.status}</th>
                <th scope="col">{t.reason}</th>
              </tr>
            </thead>
            <tbody>
              {overtimeRequests.items.map((request) => (
                <tr key={request.id}>
                  <td>{request.date}</td>
                  <td>{formatMinutes(request.minutes, messages.common)}</td>
                  <td>
                    <Badge tone={requestStatusTone(request.status)} dot>
                      {requestStatusLabel(request.status, labels)}
                    </Badge>
                  </td>
                  <td>{request.reason}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
