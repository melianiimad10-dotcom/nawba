import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import {
  formatDate,
  formatMinutes,
  formatTime,
  statusTones,
} from '@/lib/format';
import type { Locale } from '@/lib/i18n/locales';
import type { Messages } from '@/lib/i18n/messages';
import type {
  AuthenticatedUser,
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveTypeDto,
  MyAttendanceDayDto,
  OvertimeRequestDto,
  PagedResult,
} from '@workforce/shared';
import { LeaveRequestForm } from './leave-request-form';
import { OvertimeRequestForm } from './overtime-request-form';

export function emptyPage<T>(): PagedResult<T> {
  return { items: [], total: 0, page: 1, pageSize: 20 };
}

export function duration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${
    minutes % 60
  }${common.minuteShort}`;
}

export function requestStatusLabel(
  status: string,
  labels: {
    pending: string;
    approved: string;
    rejected: string;
    cancelled: string;
  },
): string {
  switch (status) {
    case 'pending':
      return labels.pending;
    case 'approved':
      return labels.approved;
    case 'rejected':
      return labels.rejected;
    case 'cancelled':
      return labels.cancelled;
    default:
      return status;
  }
}

export function requestStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

export /** Overtime Requests Panel: presentation separated from page state and data loading. */
function OvertimeRequestsPanel({
  t,
  overtimeRequests,
  messages,
  requestLabels,
}: {
  t: Messages['me'];
  overtimeRequests: PagedResult<OvertimeRequestDto>;
  messages: Messages;
  requestLabels: {
    pending: string;
    approved: string;
    rejected: string;
    cancelled: string;
  };
}) {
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
                      {requestStatusLabel(request.status, requestLabels)}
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

export /** Leave Requests Panel: presentation separated from page state and data loading. */
function LeaveRequestsPanel({
  t,
  leaveRequests,
  leaveTypes,
  balances,
  requestLabels,
}: {
  t: Messages['me'];
  leaveRequests: PagedResult<LeaveRequestDto>;
  leaveTypes: LeaveTypeDto[];
  balances: LeaveBalanceDto[];
  requestLabels: {
    pending: string;
    approved: string;
    rejected: string;
    cancelled: string;
  };
}) {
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
      {leaveRequests.items.length === 0 ? (
        <EmptyState title={t.noLeaveRequests} />
      ) : (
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
              {leaveRequests.items.map((request) => (
                <tr key={request.id}>
                  <td>{request.leaveTypeName}</td>
                  <td>{request.startDate}</td>
                  <td>{request.endDate}</td>
                  <td>
                    <Badge tone={requestStatusTone(request.status)} dot>
                      {requestStatusLabel(request.status, requestLabels)}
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

export /** Attendance History Panel: presentation separated from page state and data loading. */
function AttendanceHistoryPanel({
  t,
  history,
  user,
  locale,
  messages,
}: {
  t: Messages['me'];
  history: MyAttendanceDayDto[];
  user: AuthenticatedUser;
  locale: Locale;
  messages: Messages;
}) {
  return (
    <Panel>
      <PanelHeader
        title={t.historyTitle}
        description={t.historyHint}
        actions={<Badge tone="neutral">{history.length}</Badge>}
      />
      {history.length === 0 ? (
        <EmptyState title={t.noHistory} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.historyTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.date}</th>
                <th scope="col">{t.status}</th>
                <th scope="col">{t.checkIn}</th>
                <th scope="col">{t.checkOut}</th>
                <th scope="col">{t.worked}</th>
                <th scope="col">{t.late}</th>
              </tr>
            </thead>
            <tbody>
              {[...history].reverse().map((day) => (
                <tr key={day.date}>
                  <td>{formatDate(day.date, user.timezone, locale)}</td>
                  <td>
                    <Badge tone={statusTones[day.status]} dot>
                      {messages.status[day.status]}
                    </Badge>
                  </td>
                  <td>{formatTime(day.checkInAt, user.timezone, locale)}</td>
                  <td>{formatTime(day.checkOutAt, user.timezone, locale)}</td>
                  <td>{formatMinutes(day.workedMinutes, messages.common)}</td>
                  <td>{formatMinutes(day.lateMinutes, messages.common)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
