import { BranchOptions } from '@/components/ui/branch-options';
import type {
  AttendanceReport,
  BranchListItem,
  EmployeeListResponse,
} from '@nawba/shared';
import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  Download,
  Search,
} from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { StatCard } from '@/components/ui/stat-card';
import { Table, TableWrap } from '@/components/ui/table';
import { formatTime, statusTones } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { PrintButton } from './print-button';

function formatDuration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${minutes % 60}${common.minuteShort}`;
}

/** Date range inputs for the report filters. */
function ReportDateFields({
  from,
  to,
  t,
}: {
  from: string;
  to: string;
  t: Messages['reports'];
}) {
  return (
    <>
      <Field id="report-from" label={t.from}>
        {(props) => (
          <input {...props} type="date" name="from" defaultValue={from} />
        )}
      </Field>
      <Field id="report-to" label={t.to}>
        {(props) => (
          <input {...props} type="date" name="to" defaultValue={to} />
        )}
      </Field>
    </>
  );
}

/** Branch and employee scope selectors for the report filters. */
function ReportScopeFields({
  branchId,
  employeeId,
  branches,
  employees,
  t,
}: {
  branchId: string;
  employeeId: string;
  branches: BranchListItem[];
  employees: EmployeeListResponse;
  t: Messages['reports'];
}) {
  return (
    <>
      <Field id="report-branch" label={t.branch}>
        {(props) => (
          <select {...props} name="branchId" defaultValue={branchId}>
            <option value="">{t.allBranches}</option>
            <BranchOptions branches={branches} />
          </select>
        )}
      </Field>
      {employees.items.length > 0 ? (
        <Field id="report-employee" label={t.employee}>
          {(props) => (
            <select {...props} name="employeeId" defaultValue={employeeId}>
              <option value="">{t.allEmployees}</option>
              {employees.items.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName} ({employee.employeeNumber})
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
    </>
  );
}

/** Submit and CSV/Excel export actions for the report. */
function ReportExportActions({
  csvQuery,
  xlsQuery,
  t,
}: {
  csvQuery: string;
  xlsQuery: string;
  t: Messages['reports'];
}) {
  return (
    <div className="form-actions report-actions">
      <PrintButton label={t.print} />
      <Button
        type="submit"
        variant="primary"
        size="sm"
        leadingIcon={<Search size={16} aria-hidden="true" />}
      >
        {t.show}
      </Button>
      <ButtonLink
        href={`/api/reports/attendance?${csvQuery}`}
        variant="secondary"
        size="sm"
        leadingIcon={<Download size={16} aria-hidden="true" />}
      >
        {t.exportCsv}
      </ButtonLink>
      <ButtonLink
        href={`/api/reports/attendance?${xlsQuery}`}
        variant="secondary"
        size="sm"
        leadingIcon={<Download size={16} aria-hidden="true" />}
      >
        {t.exportExcel}
      </ButtonLink>
    </div>
  );
}

/** Renders the report date, branch, and employee filter bar with export links. */
export function ReportFiltersPanel({
  from,
  to,
  branchId,
  employeeId,
  branches,
  employees,
  csvQuery,
  xlsQuery,
  t,
}: {
  from: string;
  to: string;
  branchId: string;
  employeeId: string;
  branches: BranchListItem[];
  employees: EmployeeListResponse;
  csvQuery: string;
  xlsQuery: string;
  t: Messages['reports'];
}) {
  return (
    <Panel className="report-filters-panel">
      <PanelHeader title={t.filters} description={t.filtersHint} />
      <form method="get" className="form form-grid report-filters">
        <ReportDateFields from={from} to={to} t={t} />
        <ReportScopeFields
          branchId={branchId}
          employeeId={employeeId}
          branches={branches}
          employees={employees}
          t={t}
        />
        <ReportExportActions csvQuery={csvQuery} xlsQuery={xlsQuery} t={t} />
      </form>
    </Panel>
  );
}

/** Renders the six report summary KPI cards. */
export function ReportTotalsGrid({
  totals,
  messages,
}: {
  totals: AttendanceReport['totals'];
  messages: Messages;
}) {
  const t = messages.reports;
  return (
    <section className="report-totals" aria-label={t.totals}>
      <StatCard
        label={t.rows}
        value={totals.days}
        tone="neutral"
        icon={<CalendarDays size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.present}
        value={totals.present}
        tone="success"
        icon={<Check size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.late}
        value={totals.late}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.absent}
        value={totals.absent}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.missingCheckout}
        value={totals.missingCheckout}
        tone="warning"
        icon={<CalendarCheck2 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.totalWorked}
        value={formatDuration(totals.totalWorkedMinutes, messages.common)}
        tone="neutral"
        icon={<BarChart3 size={20} aria-hidden="true" />}
      />
    </section>
  );
}

/** Renders the paginated attendance report table. */
export function ReportTablePanel({
  report,
  timezone,
  locale,
  messages,
}: {
  report: AttendanceReport;
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.reports;
  return (
    <Panel>
      <PanelHeader
        title={t.title}
        description={`${report.from} — ${report.to}`}
        actions={<Badge tone="neutral">{report.rows.length}</Badge>}
      />
      {report.rows.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.title}</caption>
            <thead>
              <tr>
                <th scope="col">{t.date}</th>
                <th scope="col">{t.employeeNumber}</th>
                <th scope="col">{t.employeeName}</th>
                <th scope="col">{t.branchName}</th>
                <th scope="col">{t.status}</th>
                <th scope="col">{t.checkIn}</th>
                <th scope="col">{t.checkOut}</th>
                <th scope="col">{t.worked}</th>
                <th scope="col">{t.late}</th>
                <th scope="col">{t.earlyLeave}</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={`${row.date}-${row.employeeId}`}>
                  <td>{row.date}</td>
                  <td>
                    <bdi>{row.employeeNumber}</bdi>
                  </td>
                  <td>{row.employeeName}</td>
                  <td>{row.branchName}</td>
                  <td>
                    <Badge tone={statusTones[row.status]} dot>
                      {messages.status[row.status]}
                    </Badge>
                  </td>
                  <td>{formatTime(row.checkInAt, timezone, locale)}</td>
                  <td>{formatTime(row.checkOutAt, timezone, locale)}</td>
                  <td>{formatDuration(row.workedMinutes, messages.common)}</td>
                  <td>{formatDuration(row.lateMinutes, messages.common)}</td>
                  <td>
                    {formatDuration(row.earlyLeaveMinutes, messages.common)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
