import type { AttendanceReport, BranchListItem, EmployeeListResponse } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canViewEmployeeDirectory, canViewReports } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { formatDate, formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { HolidayNote } from '../holidays/holiday-note';
import { ReportFiltersPanel, ReportTablePanel, ReportTotalsGrid } from './reports-panels';
import './reports.css';

function isDate(value: string | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

type ReportSearchParams = {
  from?: string;
  to?: string;
  branchId?: string;
  employeeId?: string;
};

/** Resolves the report date range and scope filters from the query string. */
function resolveReportScope(params: ReportSearchParams, timeZone: string) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  return {
    from: isDate(params.from) ? params.from : `${today.slice(0, 7)}-01`,
    to: isDate(params.to) ? params.to : today,
    branchId: typeof params.branchId === 'string' ? params.branchId : '',
    employeeId: typeof params.employeeId === 'string' ? params.employeeId : '',
  };
}

/** Builds the attendance report query string for the current scope. */
function buildReportQuery(scope: ReturnType<typeof resolveReportScope>) {
  const query = new URLSearchParams({ from: scope.from, to: scope.to });
  if (scope.branchId) query.set('branchId', scope.branchId);
  if (scope.employeeId) query.set('employeeId', scope.employeeId);
  return query;
}

/** Loads the report, branches, and employee directory in parallel. */
async function loadReportData(
  user: Awaited<ReturnType<typeof requireUser>>,
  token: string | undefined,
  query: URLSearchParams,
) {
  const emptyEmployees: EmployeeListResponse = {
    items: [],
    total: 0,
    page: 1,
    pageSize: 100,
  };
  const [report, organization, branches, employees] = await Promise.all([
    apiFetch<AttendanceReport>(`/api/reports/attendance?${query.toString()}`, {}, token).catch(() => null),
    apiFetch<{ name: string }>(`/api/organizations/${user.organizationId}`, {}, token).catch(() => null),
    apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(() => []),
    canViewEmployeeDirectory(user)
      ? apiFetch<EmployeeListResponse>('/api/employees?page=1&pageSize=100', {}, token).catch(
          () => emptyEmployees,
        )
      : Promise.resolve(emptyEmployees),
  ]);
  return { report, organization, branches, employees };
}

/** Attendance reporting page with date/branch/employee filters and CSV/Excel exports. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<ReportSearchParams> }) {
  const user = await requireUser();
  if (!canViewReports(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.reports;
  const scope = resolveReportScope(await searchParams, user.timezone);
  const { report, organization, branches, employees, csvQuery, xlsQuery } = await reportWithExports(
    user,
    token,
    scope,
  );

  const filteredOn = [
    branches.find(({ id }) => id === scope.branchId)?.name,
    employees.items.find(({ id }) => id === scope.employeeId)?.fullName,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="stack report-page">
      <header className="report-paper">
        <div>
          <p>{organization?.name}</p>
          <h1>{t.title}</h1>
          <p>
            {interpolate(t.period, {
              from: formatDate(scope.from, 'UTC', locale),
              to: formatDate(scope.to, 'UTC', locale),
            })}
          </p>
          {filteredOn ? <p>{filteredOn}</p> : null}
        </div>
        <p>Nawba</p>
      </header>
      <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.subtitle} />
      <ReportFiltersPanel
        from={scope.from}
        to={scope.to}
        branchId={scope.branchId}
        employeeId={scope.employeeId}
        branches={branches}
        employees={employees}
        csvQuery={csvQuery.toString()}
        xlsQuery={xlsQuery.toString()}
        t={t}
      />
      {!report ? (
        <div className="alert alert-danger" role="alert">
          {t.error}
        </div>
      ) : (
        <>
          <HolidayNote from={report.from} to={report.to} locale={locale} />
          <ReportTotalsGrid totals={report.totals} messages={messages} />
          <ReportTablePanel report={report} timezone={user.timezone} locale={locale} messages={messages} />
          <footer className="report-paper report-sign">
            <p>
              {interpolate(t.issued, {
                date: formatDateTime(new Date().toISOString(), user.timezone, locale),
                name: user.fullName,
              })}
            </p>
            <p>{t.signature}</p>
          </footer>
        </>
      )}
    </div>
  );
}

async function reportWithExports(
  user: Parameters<typeof loadReportData>[0],
  token: Parameters<typeof loadReportData>[1],
  scope: ReturnType<typeof resolveReportScope>,
) {
  const query = buildReportQuery(scope);
  const csvQuery = new URLSearchParams(query);
  csvQuery.set('format', 'csv');
  const xlsQuery = new URLSearchParams(query);
  xlsQuery.set('format', 'xls');
  const { report, organization, branches, employees } = await loadReportData(user, token, query);
  return { report, organization, branches, employees, csvQuery, xlsQuery };
}
