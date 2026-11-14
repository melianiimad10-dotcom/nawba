import type {
  AttendanceReport,
  BranchListItem,
  EmployeeListResponse,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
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
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { StatCard } from '@/components/ui/stat-card';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import {
  formatTime,
  statusTones,
} from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import {
  canViewEmployeeDirectory,
  canViewReports,
} from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';

function isDate(value: string | undefined): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  );
}

function duration(
  minutes: number,
  common: { hourShort: string; minuteShort: string },
): string {
  return `${Math.floor(minutes / 60)}${common.hourShort} ${
    minutes % 60
  }${common.minuteShort}`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    branchId?: string;
    employeeId?: string;
  }>;
}) {
  const user = await requireUser();

  if (!canViewReports(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.reports;
  const params = await searchParams;
  const now = new Date();
  const defaultFrom = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1,
  ).padStart(2, '0')}-01`;
  const defaultTo = now.toISOString().slice(0, 10);
  const from = isDate(params.from) ? params.from : defaultFrom;
  const to = isDate(params.to) ? params.to : defaultTo;
  const branchId =
    typeof params.branchId === 'string' ? params.branchId : '';
  const employeeId =
    typeof params.employeeId === 'string'
      ? params.employeeId
      : '';

  const query = new URLSearchParams({ from, to });
  if (branchId) query.set('branchId', branchId);
  if (employeeId) query.set('employeeId', employeeId);

  const csvQuery = new URLSearchParams(query);
  csvQuery.set('format', 'csv');
  const xlsQuery = new URLSearchParams(query);
  xlsQuery.set('format', 'xls');

  const [report, branches, employees] = await Promise.all([
    apiFetch<AttendanceReport>(
      `/api/reports/attendance?${query.toString()}`,
      {},
      token,
    ).catch(() => null),
    apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(
      () => [],
    ),
    canViewEmployeeDirectory(user)
      ? apiFetch<EmployeeListResponse>(
          '/api/employees?page=1&pageSize=100',
          {},
          token,
        ).catch(() => ({
          items: [],
          total: 0,
          page: 1,
          pageSize: 100,
        }))
      : Promise.resolve({
          items: [],
          total: 0,
          page: 1,
          pageSize: 100,
        } as EmployeeListResponse),
  ]);

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.subtitle}
      />

      <Panel>
        <PanelHeader
          title={t.filters}
          description={t.filtersHint}
        />
        <form
          method="get"
          className="form form-grid report-filters"
        >
          <Field id="report-from" label={t.from}>
            {(props) => (
              <input
                {...props}
                type="date"
                name="from"
                defaultValue={from}
              />
            )}
          </Field>

          <Field id="report-to" label={t.to}>
            {(props) => (
              <input
                {...props}
                type="date"
                name="to"
                defaultValue={to}
              />
            )}
          </Field>

          <Field id="report-branch" label={t.branch}>
            {(props) => (
              <select
                {...props}
                name="branchId"
                defaultValue={branchId}
              >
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
                <select
                  {...props}
                  name="employeeId"
                  defaultValue={employeeId}
                >
                  <option value="">{t.allEmployees}</option>
                  {employees.items.map((employee) => (
                    <option
                      key={employee.id}
                      value={employee.id}
                    >
                      {employee.fullName} (
                      {employee.employeeNumber})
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
              leadingIcon={
                <Download size={16} aria-hidden="true" />
              }
            >
              {t.exportCsv}
            </ButtonLink>
            <ButtonLink
              href={`/api/reports/attendance?${xlsQuery.toString()}`}
              variant="secondary"
              size="sm"
              leadingIcon={
                <Download size={16} aria-hidden="true" />
              }
            >
              {t.exportExcel}
            </ButtonLink>
          </div>
        </form>
      </Panel>

      {!report ? (
        <div className="alert alert-danger" role="alert">
          {t.error}
        </div>
      ) : (
        <>
          <section
            className="report-totals"
            aria-label={t.totals}
          >
            <StatCard
              label={t.rows}
              value={report.totals.days}
              tone="neutral"
              icon={
                <CalendarDays size={20} aria-hidden="true" />
              }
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
              icon={
                <AlertCircle size={20} aria-hidden="true" />
              }
            />
            <StatCard
              label={t.missingCheckout}
              value={report.totals.missingCheckout}
              tone="warning"
              icon={
                <CalendarCheck2
                  size={20}
                  aria-hidden="true"
                />
              }
            />
            <StatCard
              label={t.totalWorked}
              value={duration(
                report.totals.totalWorkedMinutes,
                messages.common,
              )}
              tone="neutral"
              icon={
                <BarChart3 size={20} aria-hidden="true" />
              }
            />
          </section>

          <Panel>
            <PanelHeader
              title={t.title}
              description={`${report.from} — ${report.to}`}
              actions={
                <Badge tone="neutral">
                  {report.rows.length}
                </Badge>
              }
            />
            {report.rows.length === 0 ? (
              <EmptyState title={t.empty} />
            ) : (
              <TableWrap>
                <Table>
                  <caption className="sr-only">
                    {t.title}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t.date}</th>
                      <th scope="col">
                        {t.employeeNumber}
                      </th>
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
                      <tr
                        key={`${row.date}-${row.employeeId}`}
                      >
                        <td>{row.date}</td>
                        <td>
                          <bdi>{row.employeeNumber}</bdi>
                        </td>
                        <td>{row.employeeName}</td>
                        <td>{row.branchName}</td>
                        <td>
                          <Badge
                            tone={statusTones[row.status]}
                            dot
                          >
                            {messages.status[row.status]}
                          </Badge>
                        </td>
                        <td>
                          {formatTime(
                            row.checkInAt,
                            user.timezone,
                            locale,
                          )}
                        </td>
                        <td>
                          {formatTime(
                            row.checkOutAt,
                            user.timezone,
                            locale,
                          )}
                        </td>
                        <td>
                          {duration(
                            row.workedMinutes,
                            messages.common,
                          )}
                        </td>
                        <td>
                          {duration(
                            row.lateMinutes,
                            messages.common,
                          )}
                        </td>
                        <td>
                          {duration(
                            row.earlyLeaveMinutes,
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
        </>
      )}
    </div>
  );
}
