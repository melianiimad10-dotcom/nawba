import type {
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveTypeDto,
  MyAttendanceDayDto,
  MyAttendanceStatsDto,
  MyProfileDto,
  NotificationDto,
  OvertimeRequestDto,
  PagedResult,
} from '@workforce/shared';
import {
  AlertCircle,
  BarChart3,
  Check,
  Clock3,
  MapPin,
  ScanLine,
} from '@/components/icons';
import { WorkdayHeader } from '@/components/workday-header';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { StatCard } from '@/components/ui/stat-card';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import {
  formatDate,
  formatDateTime,
  formatMinutes,
  formatTime,
  statusTones,
} from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken, requireUser } from '@/lib/session';
import { LeaveRequestForm } from './leave-request-form';
import { MarkAllReadButton } from './mark-all-read-button';
import { MeTabs, type MeTab } from './me-tabs';
import { OvertimeRequestForm } from './overtime-request-form';
import { SelfAttendanceActions } from './self-attendance-actions';
import { SelfProfileForm } from './self-profile-form';
import { PaymentHistory, type HistorySlip } from '../payroll/payment-history';

function emptyPage<T>(): PagedResult<T> {
  return { items: [], total: 0, page: 1, pageSize: 20 };
}

function duration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${
    minutes % 60
  }${common.minuteShort}`;
}

function requestStatusLabel(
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

function requestStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

export default async function MePage() {
  const user = await requireUser();
  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.me;

  if (!user.employeeId) {
    return (
      <div className="stack">
        <PageHeader
          eyebrow={t.eyebrow}
          title={t.notLinkedTitle}
          description={t.notLinkedHint}
        />
        <div className="alert alert-danger" role="alert">
          {t.notLinkedHint}
        </div>
      </div>
    );
  }

  async function load<T>(path: string, fallback: T): Promise<T> {
    try {
      return await apiFetch<T>(path, {}, token);
    } catch {
      return fallback;
    }
  }

  const fallbackProfile: MyProfileDto = {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      organizationId: user.organizationId,
      branchId: user.branchId,
      employeeId: user.employeeId,
      roles: user.roles,
    },
    employee: null,
  };

  const fallbackStats: MyAttendanceStatsDto = {
    from: '',
    to: '',
    days: 0,
    presentDays: 0,
    lateDays: 0,
    absentDays: 0,
    missingCheckoutDays: 0,
    totalWorkedMinutes: 0,
    totalLateMinutes: 0,
    totalEarlyLeaveMinutes: 0,
  };

  const [
    profile,
    today,
    history,
    stats,
    balances,
    leaveTypes,
    leaveRequests,
    overtimeRequests,
    notifications,
    payslips,
  ] = await Promise.all([
    load<MyProfileDto>('/api/me/profile', fallbackProfile),
    load<MyAttendanceDayDto | null>(
      '/api/me/attendance/today',
      null,
    ),
    load<MyAttendanceDayDto[]>('/api/me/attendance', []),
    load<MyAttendanceStatsDto>(
      '/api/me/attendance/stats',
      fallbackStats,
    ),
    load<LeaveBalanceDto[]>('/api/leave/balances', []),
    load<LeaveTypeDto[]>('/api/leave/types', []),
    load<PagedResult<LeaveRequestDto>>(
      '/api/leave/requests?pageSize=20',
      emptyPage<LeaveRequestDto>(),
    ),
    load<PagedResult<OvertimeRequestDto>>(
      '/api/overtime/requests?pageSize=20',
      emptyPage<OvertimeRequestDto>(),
    ),
    load<PagedResult<NotificationDto>>(
      '/api/notifications?unreadOnly=true&pageSize=5',
      emptyPage<NotificationDto>(),
    ),
    load<HistorySlip[] | null>('/api/payroll/mine', null),
  ]);

  const employee = profile.employee;

  if (!employee) {
    return (
      <div className="stack">
        <PageHeader
          eyebrow={t.eyebrow}
          title={t.notLinkedTitle}
          description={t.notLinkedHint}
        />
        <div className="alert alert-danger" role="alert">
          {t.notLinkedHint}
        </div>
      </div>
    );
  }

  const requestLabels = {
    pending: t.pending,
    approved: t.approved,
    rejected: t.rejected,
    cancelled: t.cancelled,
  };

  const historyPanel = (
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
            <caption className="sr-only">
              {t.historyTitle}
            </caption>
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
                  <td>
                    {formatDate(
                      day.date,
                      user.timezone,
                      locale,
                    )}
                  </td>
                  <td>
                    <Badge
                      tone={statusTones[day.status]}
                      dot
                    >
                      {messages.status[day.status]}
                    </Badge>
                  </td>
                  <td>
                    {formatTime(
                      day.checkInAt,
                      user.timezone,
                      locale,
                    )}
                  </td>
                  <td>
                    {formatTime(
                      day.checkOutAt,
                      user.timezone,
                      locale,
                    )}
                  </td>
                  <td>
                    {formatMinutes(
                      day.workedMinutes,
                      messages.common,
                    )}
                  </td>
                  <td>
                    {formatMinutes(
                      day.lateMinutes,
                      messages.common,
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );

  const leavePanel = (
    <Panel>
      <PanelHeader
        title={t.leaveTitle}
        description={t.leaveHint}
        actions={
          <div className="me-panel-actions">
            <Badge tone="neutral">
              {leaveRequests.total}
            </Badge>
            <LeaveRequestForm leaveTypes={leaveTypes} />
          </div>
        }
      />
      {balances.length > 0 ? (
        <TableWrap>
          <Table>
            <caption className="sr-only">
              {t.leaveTitle}
            </caption>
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
            <caption className="sr-only">
              {t.leaveTitle}
            </caption>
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
                    <Badge
                      tone={requestStatusTone(request.status)}
                      dot
                    >
                      {requestStatusLabel(
                        request.status,
                        requestLabels,
                      )}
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

  const overtimePanel = (
    <Panel>
      <PanelHeader
        title={t.overtimeTitle}
        description={t.overtimeHint}
        actions={
          <div className="me-panel-actions">
            <Badge tone="neutral">
              {overtimeRequests.total}
            </Badge>
            <OvertimeRequestForm />
          </div>
        }
      />
      {overtimeRequests.items.length === 0 ? (
        <EmptyState title={t.noOvertimeRequests} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">
              {t.overtimeTitle}
            </caption>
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
                  <td>
                    {formatMinutes(
                      request.minutes,
                      messages.common,
                    )}
                  </td>
                  <td>
                    <Badge
                      tone={requestStatusTone(request.status)}
                      dot
                    >
                      {requestStatusLabel(
                        request.status,
                        requestLabels,
                      )}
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

  const notificationsPanel = (
    <Panel>
      <PanelHeader
        title={t.notificationsTitle}
        description={t.notificationsHint}
        actions={<MarkAllReadButton />}
      />
      {notifications.items.length === 0 ? (
        <EmptyState title={t.noNotifications} />
      ) : (
        <ul className="me-notifications">
          {notifications.items.map((notification) => {
            const kind =
              t.notificationKinds[
                notification.kind as keyof typeof t.notificationKinds
              ] ?? notification.kind;

            return (
              <li
                className="me-notification"
                key={notification.id}
              >
                <span
                  className="me-notification-dot"
                  aria-hidden="true"
                />
                <div>
                  <p className="me-notification-kind">{kind}</p>
                  <p className="muted">
                    {formatDateTime(
                      notification.createdAt,
                      user.timezone,
                      locale,
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );

  const tabs: MeTab[] = [
    {
      id: 'history',
      label: t.historyTitle,
      count: history.length,
      content: historyPanel,
    },
    {
      id: 'leave',
      label: t.leaveTitle,
      count: leaveRequests.total,
      content: leavePanel,
    },
    {
      id: 'overtime',
      label: t.overtimeTitle,
      count: overtimeRequests.total,
      content: overtimePanel,
    },
    {
      id: 'notifications',
      label: t.notificationsTitle,
      count: notifications.total,
      content: notificationsPanel,
    },
  ];

  return (
    <div className="stack me-workspace">
      <WorkdayHeader
        eyebrow={t.eyebrow}
        title={employee.fullName}
        description={[employee.jobTitle, employee.department?.name]
          .filter(Boolean)
          .join(' · ')}
        date={today?.date}
        locale={locale}
        meta={
          <>
            <span className="workday-branch">
              <MapPin size={15} aria-hidden="true" />
              {employee.branch.name}
            </span>
            <span className="workday-employee-id">
              <span className="sr-only">{t.employeeNumber} </span>
              <bdi>{employee.employeeNumber}</bdi>
            </span>
          </>
        }
        actions={
          <>
            <ButtonLink
              href="/scan"
              variant="primary"
              size="sm"
              leadingIcon={<ScanLine size={16} aria-hidden="true" />}
            >
              {messages.qr.openScanner}
            </ButtonLink>
            <SelfProfileForm employee={employee} />
          </>
        }
      />

      <Panel className="me-today">
        <PanelHeader
          title={t.todayTitle}
          description={today ? t.todayHint : undefined}
          actions={
            today && <Badge tone={statusTones[today.status]} dot>
              {messages.status[today.status]}
            </Badge>
          }
        />
        {today ? (
          <>
            <dl className="me-today-grid">
              <div className="me-metric">
                <dt>{t.checkIn}</dt>
                <dd>{formatTime(today.checkInAt, user.timezone, locale)}</dd>
              </div>
              <div className="me-metric">
                <dt>{t.checkOut}</dt>
                <dd>{formatTime(today.checkOutAt, user.timezone, locale)}</dd>
              </div>
              <div className="me-metric">
                <dt>{t.worked}</dt>
                <dd>{formatMinutes(today.workedMinutes, messages.common)}</dd>
              </div>
              <div className="me-metric">
                <dt>{t.late}</dt>
                <dd>{formatMinutes(today.lateMinutes, messages.common)}</dd>
              </div>
            </dl>
            <SelfAttendanceActions today={today} />
          </>
        ) : (
          <p className="alert alert-danger" role="alert">{messages.errors.generic}</p>
        )}
      </Panel>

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
          value={duration(
            stats.totalWorkedMinutes,
            messages.common,
          )}
          tone="neutral"
          icon={<BarChart3 size={20} aria-hidden="true" />}
        />
      </section>

      <MeTabs tabs={tabs} ariaLabel={t.title} />
      {payslips ? <PaymentHistory slips={payslips} locale={locale} /> : <p role="alert">{messages.errors.generic}</p>}
    </div>
  );
}
