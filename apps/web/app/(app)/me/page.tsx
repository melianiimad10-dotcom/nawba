import type {
  CorrectionRequestDto,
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
import { LoadFailed } from '@/components/ui/load-failed';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import type { Locale, Messages } from '@/lib/i18n/types';
import { getSessionToken, requireUser } from '@/lib/session';
import { HIDDEN_PAGES } from '@/lib/vocabulary';
import { PaymentHistory, type HistorySlip } from '../payroll/payment-history';
import {
  MeCorrectionsPanel,
  MeHistoryPanel,
  MeLeavePanel,
  MeNotificationsPanel,
  MeOvertimePanel,
  MeStatsGrid,
  MeTodayPanel,
} from './me-panels';
import { MeTabs, type MeTab } from './me-tabs';
import { SelfProfileForm } from './self-profile-form';

/** Each part is null when it could not be read, which is not the same as empty. */
async function loadWorkspaceData(token: string, employeeId: string) {
  const load = <T,>(path: string) => apiFetch<T>(path, {}, token).catch(() => null);
  const [
    profile,
    today,
    history,
    stats,
    corrections,
    balances,
    leaveTypes,
    leaveRequests,
    overtimeRequests,
    notifications,
    payslips,
  ] = await Promise.all([
    load<MyProfileDto>('/api/me/profile'),
    load<MyAttendanceDayDto>('/api/me/attendance/today'),
    load<MyAttendanceDayDto[]>('/api/me/attendance'),
    load<MyAttendanceStatsDto>('/api/me/attendance/stats'),
    load<PagedResult<CorrectionRequestDto>>(
      `/api/attendance/corrections?pageSize=20&employeeId=${employeeId}`,
    ),
    load<LeaveBalanceDto[]>('/api/leave/balances'),
    load<LeaveTypeDto[]>('/api/leave/types'),
    load<PagedResult<LeaveRequestDto>>('/api/leave/requests?pageSize=20'),
    load<PagedResult<OvertimeRequestDto>>('/api/overtime/requests?pageSize=20'),
    load<PagedResult<NotificationDto>>('/api/notifications?unreadOnly=true&pageSize=5'),
    load<HistorySlip[]>('/api/payroll/mine'),
  ]);
  return {
    profile,
    today,
    history,
    stats,
    corrections,
    leave: balances && leaveTypes && leaveRequests && { balances, leaveTypes, leaveRequests },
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
  const tabs: MeTab[] = [
    {
      id: 'history',
      label: t.historyTitle,
      count: data.history?.length ?? null,
      content: data.history && (
        <MeHistoryPanel
          history={data.history}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
    {
      id: 'corrections',
      label: t.correctionsTitle,
      count: data.corrections?.total ?? null,
      content: data.corrections && (
        <MeCorrectionsPanel
          corrections={data.corrections}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
    {
      id: 'leave',
      label: t.leaveTitle,
      count: data.leave?.leaveRequests.total ?? null,
      content: data.leave && <MeLeavePanel {...data.leave} messages={messages} />,
    },
    {
      id: 'overtime',
      label: t.overtimeTitle,
      count: data.overtimeRequests?.total ?? null,
      content: data.overtimeRequests && (
        <MeOvertimePanel
          overtimeRequests={data.overtimeRequests}
          messages={messages}
        />
      ),
    },
    {
      id: 'notifications',
      label: t.notificationsTitle,
      count: data.notifications?.total ?? null,
      content: data.notifications && (
        <MeNotificationsPanel
          notifications={data.notifications}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
  ];
  return tabs.map((tab) => ({ ...tab, content: tab.content || <LoadFailed /> }));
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
  const employee = data.profile?.employee;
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
      {data.stats ? <MeStatsGrid stats={data.stats} messages={messages} /> : <LoadFailed />}
      <MeTabs tabs={tabs} ariaLabel={t.title} />
      {HIDDEN_PAGES[user.organizationKind ?? 'company'].has('/payroll') ? null : data.payslips ? (
        <PaymentHistory slips={data.payslips} locale={locale} />
      ) : (
        <LoadFailed />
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

  const data = await loadWorkspaceData(token ?? '', user.employeeId);
  if (!data.profile) {
    return (
      <div className="stack">
        <PageHeader eyebrow={t.eyebrow} title={t.title} />
        <LoadFailed />
      </div>
    );
  }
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
