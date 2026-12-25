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
} from '@nawba/shared';
import { MapPin, ScanLine } from '@/components/icons';
import { WorkdayHeader } from '@/components/workday-header';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import type { Locale, Messages } from '@/lib/i18n/types';
import { getSessionToken, requireUser } from '@/lib/session';
import { HIDDEN_PAGES } from '@/lib/vocabulary';
import { PaymentHistory, type HistorySlip } from '../payroll/payment-history';
import {
  MeHistoryPanel,
  MeLeavePanel,
  MeNotificationsPanel,
  MeOvertimePanel,
  MeStatsGrid,
  MeTodayPanel,
} from './me-panels';
import { MeTabs, type MeTab } from './me-tabs';
import { SelfProfileForm } from './self-profile-form';

function emptyPage<T>(): PagedResult<T> {
  return { items: [], total: 0, page: 1, pageSize: 20 };
}

async function safeLoad<T>(
  path: string,
  token: string,
  fallback: T,
): Promise<T> {
  try {
    return await apiFetch<T>(path, {}, token);
  } catch {
    return fallback;
  }
}

async function loadWorkspaceData(
  user: Awaited<ReturnType<typeof requireUser>>,
  token: string,
) {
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
    safeLoad('/api/me/profile', token, fallbackProfile),
    safeLoad<MyAttendanceDayDto | null>('/api/me/attendance/today', token, null),
    safeLoad<MyAttendanceDayDto[]>('/api/me/attendance', token, []),
    safeLoad('/api/me/attendance/stats', token, fallbackStats),
    safeLoad<LeaveBalanceDto[]>('/api/leave/balances', token, []),
    safeLoad<LeaveTypeDto[]>('/api/leave/types', token, []),
    safeLoad('/api/leave/requests?pageSize=20', token, emptyPage<LeaveRequestDto>()),
    safeLoad('/api/overtime/requests?pageSize=20', token, emptyPage<OvertimeRequestDto>()),
    safeLoad('/api/notifications?unreadOnly=true&pageSize=5', token, emptyPage<NotificationDto>()),
    safeLoad<HistorySlip[] | null>('/api/payroll/mine', token, null),
  ]);
  return {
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
  };
}

/** Compact notice shown when the account is not linked to an employee record. */
function MeNotLinked({ t }: { t: Messages['me'] }) {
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

/** Builds the self-service tabs with their panel content. */
function buildMeTabs(
  data: Awaited<ReturnType<typeof loadWorkspaceData>>,
  user: Awaited<ReturnType<typeof requireUser>>,
  locale: Locale,
  messages: Messages,
): MeTab[] {
  const t = messages.me;
  return [
    {
      id: 'history',
      label: t.historyTitle,
      count: data.history.length,
      content: (
        <MeHistoryPanel
          history={data.history}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
    {
      id: 'leave',
      label: t.leaveTitle,
      count: data.leaveRequests.total,
      content: (
        <MeLeavePanel
          balances={data.balances}
          leaveTypes={data.leaveTypes}
          leaveRequests={data.leaveRequests}
          messages={messages}
        />
      ),
    },
    {
      id: 'overtime',
      label: t.overtimeTitle,
      count: data.overtimeRequests.total,
      content: (
        <MeOvertimePanel
          overtimeRequests={data.overtimeRequests}
          messages={messages}
        />
      ),
    },
    {
      id: 'notifications',
      label: t.notificationsTitle,
      count: data.notifications.total,
      content: (
        <MeNotificationsPanel
          notifications={data.notifications}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
  ];
}

/** Renders the employee workspace header, panels, and payroll history. */
function MeWorkspace({
  data,
  user,
  locale,
  messages,
}: {
  data: Awaited<ReturnType<typeof loadWorkspaceData>>;
  user: Awaited<ReturnType<typeof requireUser>>;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.me;
  const employee = data.profile.employee;
  const employeeId = user.employeeId;
  if (!employee || !employeeId) return null;
  const tabs = buildMeTabs(data, user, locale, messages);

  return (
    <div className="stack me-workspace">
      <WorkdayHeader
        eyebrow={t.eyebrow}
        title={employee.fullName}
        description={[employee.jobTitle, employee.department?.name]
          .filter(Boolean)
          .join(' · ')}
        date={data.today?.date}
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
              variant="secondary"
              size="sm"
              leadingIcon={<ScanLine size={16} aria-hidden="true" />}
            >
              {messages.qr.openScanner}
            </ButtonLink>
            <SelfProfileForm employee={employee} />
          </>
        }
      />
      <MeTodayPanel
        today={data.today}
        timezone={user.timezone}
        locale={locale}
        messages={messages}
        owner={{
          userId: user.id,
          employeeId,
          organizationId: user.organizationId,
        }}
      />
      <MeStatsGrid stats={data.stats} messages={messages} />
      <MeTabs tabs={tabs} ariaLabel={t.title} />
      {HIDDEN_PAGES[user.organizationKind ?? 'company'].has('/payroll') ? null : data.payslips ? (
        <PaymentHistory slips={data.payslips} locale={locale} />
      ) : (
        <p role="alert">{messages.errors.generic}</p>
      )}
    </div>
  );
}

/** Employee self-service home page displaying attendance, requests, notifications, and payslips. */
export default async function MePage() {
  const user = await requireUser();
  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.me;

  if (!user.employeeId) {
    return <MeNotLinked t={t} />;
  }

  const data = await loadWorkspaceData(user, token ?? '');
  if (!data.profile.employee) {
    return <MeNotLinked t={t} />;
  }

  return (
    <MeWorkspace
      data={data}
      user={user}
      locale={locale}
      messages={messages}
    />
  );
}
