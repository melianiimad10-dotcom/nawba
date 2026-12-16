import type {
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveTypeDto,
  PagedResult,
} from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import type { Messages } from '@/lib/i18n/types';
import { LeaveRequestForm } from './leave-request-form';
import {
  requestStatusLabel,
  requestStatusTone,
  type RequestStatusLabels,
} from './me-panel-helpers';

/** Renders leave balances, request creation drawer, and submitted leave requests. */
export function MeLeavePanel({
  balances,
  leaveTypes,
  leaveRequests,
  messages,
}: {
  balances: LeaveBalanceDto[];
  leaveTypes: LeaveTypeDto[];
  leaveRequests: PagedResult<LeaveRequestDto>;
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
        title={t.leaveTitle}
        description={t.leaveHint}
        actions={
          <div className="me-panel-actions">
            <Badge tone="neutral">{leaveRequests.total}</Badge>
            <LeaveRequestForm leaveTypes={leaveTypes} />
          </div>
        }
      />
      {balances.length > 0 ? (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.leaveTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.leaveType}</th>
                <th scope="col">{t.balance}</th>
                <th scope="col">{t.remaining}</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((balance) => (
                <tr key={balance.id}>
                  <td>{balance.leaveTypeName}</td>
                  <td>{balance.entitledDays}</td>
                  <td>{balance.remainingDays}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : null}
      <LeaveRequestsTable
        requests={leaveRequests.items}
        labels={labels}
        messages={messages}
      />
    </Panel>
  );
}

function LeaveRequestsTable({
  requests,
  labels,
  messages,
}: {
  requests: LeaveRequestDto[];
  labels: RequestStatusLabels;
  messages: Messages;
}) {
  const t = messages.me;
  if (requests.length === 0) return <EmptyState title={t.noLeaveRequests} />;
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.leaveTitle}</caption>
        <thead>
          <tr>
            <th scope="col">{t.leaveType}</th>
            <th scope="col">{t.startDate}</th>
            <th scope="col">{t.endDate}</th>
            <th scope="col">{t.status}</th>
            <th scope="col">{t.reason}</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => (
            <tr key={request.id}>
              <td>{request.leaveTypeName}</td>
              <td>{request.startDate}</td>
              <td>{request.endDate}</td>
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
  );
}
