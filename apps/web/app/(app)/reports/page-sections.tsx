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
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Field } from '@/components/ui/field';
import { StatCard } from '@/components/ui/stat-card';
import type { Messages } from '@/lib/i18n/messages';
import type {
  AttendanceReport,
  BranchListItem,
  EmployeeListResponse,
} from '@workforce/shared';

export function isDate(value: string | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function duration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${
    minutes % 60
  }${common.minuteShort}`;
}

export /** Report Totals: presentation separated from page state and data loading. */
function ReportTotals({
  t,
  report,
  messages,
}: {
  t: Messages['reports'];
  report: AttendanceReport;
  messages: Messages;
}) {
  return (
    <section className="report-totals" aria-label={t.totals}>
      <StatCard
        label={t.rows}
        value={report.totals.days}
        tone="neutral"
        icon={<CalendarDays size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.present}
        value={report.totals.present}
        tone="success"
        icon={<Check size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.late}
        value={report.totals.late}
        tone="warning"
        icon={<Clock3 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.absent}
        value={report.totals.absent}
        tone="danger"
        icon={<AlertCircle size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.missingCheckout}
        value={report.totals.missingCheckout}
        tone="warning"
        icon={<CalendarCheck2 size={20} aria-hidden="true" />}
      />
      <StatCard
        label={t.totalWorked}
        value={duration(report.totals.totalWorkedMinutes, messages.common)}
        tone="neutral"
        icon={<BarChart3 size={20} aria-hidden="true" />}
      />
    </section>
  );
}

export /** Report Filters: presentation separated from page state and data loading. */
function ReportFilters({
  t,
  from,
  to,
  branchId,
  branches,
  employees,
  employeeId,
  csvQuery,
  xlsQuery,
}: {
  t: Messages['reports'];
  from: string;
  to: string;
  branchId: string;
  branches: BranchListItem[] | never[];
  employees: EmployeeListResponse;
  employeeId: string;
  csvQuery: URLSearchParams;
  xlsQuery: URLSearchParams;
}) {
  return (
    <form method="get" className="form form-grid report-filters">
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

      <Field id="report-branch" label={t.branch}>
        {(props) => (
          <select {...props} name="branchId" defaultValue={branchId}>
            <option value="">{t.allBranches}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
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

      <div className="form-actions report-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          leadingIcon={<Search size={16} aria-hidden="true" />}
        >
          {t.show}
        </Button>
        <ButtonLink
          href={`/api/reports/attendance?${csvQuery.toString()}`}
          variant="secondary"
          size="sm"
          leadingIcon={<Download size={16} aria-hidden="true" />}
        >
          {t.exportCsv}
        </ButtonLink>
        <ButtonLink
          href={`/api/reports/attendance?${xlsQuery.toString()}`}
          variant="secondary"
          size="sm"
          leadingIcon={<Download size={16} aria-hidden="true" />}
        >
          {t.exportExcel}
        </ButtonLink>
      </div>
    </form>
  );
}
