import { canManageHR } from '@nawba/shared';
import type {
  BranchListItem,
  EmployeeListItem,
  EmployeeListResponse,
} from '@nawba/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/messages';
import { getI18n } from '@/lib/i18n/server';
import type { Locale } from '@/lib/i18n/types';
import { canViewEmployeeDirectory, hasAnyRole } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { payrollCopy } from '../payroll/copy';
import { CreateEmployeeDrawer } from './create-employee-drawer';
import { EmployeeActions } from './employee-actions';

function employeeStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'terminated') return 'danger';
  return 'neutral';
}

function EmployeeRow({
  employee,
  branches,
  showHR,
  showPayments,
  showViews,
  locale,
  messages,
}: {
  employee: EmployeeListItem;
  branches: BranchListItem[];
  showHR: boolean;
  showPayments: boolean;
  showViews: boolean;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.employees;
  const typeLabels: Record<string, string> = t.types;
  const statusLabel =
    employee.status === 'active'
      ? t.active
      : employee.status === 'suspended'
        ? t.statusSuspended
        : employee.status === 'terminated'
          ? t.statusTerminated
          : employee.status;
  return (
    <tr>
      <td>
        <div className="person">
          <Avatar name={employee.fullName} size="sm" />
          <div>
            <p className="person-name">
              {showHR ? (
                <Link href={`/hr?employee=${employee.id}`}>
                  {employee.fullName}
                </Link>
              ) : (
                employee.fullName
              )}
            </p>
            <p className="person-meta">
              <bdi>{employee.employeeNumber}</bdi>
            </p>
          </div>
        </div>
      </td>
      <td>{employee.branch.name}</td>
      <td>{employee.department?.name ?? messages.common.notAvailable}</td>
      <td>{employee.jobTitle ?? messages.common.notAvailable}</td>
      <td>{typeLabels[employee.employmentType] ?? employee.employmentType}</td>
      <td>
        <Badge tone={employeeStatusTone(employee.status)} dot>
          {statusLabel}
        </Badge>
      </td>
      <td>
        <EmployeeActions employee={employee} branches={branches} />
        {showPayments && (
          <Link href={`/employees/${employee.id}/payments`}>
            {payrollCopy[locale].history}
          </Link>
        )}
        {showViews && (
          <Link href={`/file-views?employee=${employee.id}`}>
            {messages.nav.fileViewsHint}
          </Link>
        )}
      </td>
    </tr>
  );
}

function EmployeesTable({
  employees,
  branches,
  showHR,
  showPayments,
  showViews,
  locale,
  messages,
}: {
  employees: EmployeeListItem[];
  branches: BranchListItem[];
  showHR: boolean;
  showPayments: boolean;
  showViews: boolean;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.employees;
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.listTitle}</caption>
        <thead>
          <tr>
            <th scope="col">{messages.table.employee}</th>
            <th scope="col">{t.fields.branch}</th>
            <th scope="col">{t.fields.department}</th>
            <th scope="col">{t.fields.jobTitle}</th>
            <th scope="col">{t.fields.employmentType}</th>
            <th scope="col">{t.fields.status}</th>
            <th scope="col">{messages.common.actions}</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => (
            <EmployeeRow
              key={employee.id}
              employee={employee}
              branches={branches}
              showHR={showHR}
              showPayments={showPayments}
              showViews={showViews}
              locale={locale}
              messages={messages}
            />
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/** Employee directory page with onboarding drawer, transfers, and status controls. */
export default async function EmployeesPage() {
  const user = await requireUser();
  if (!canViewEmployeeDirectory(user)) {
    redirect('/dashboard');
  }
  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const showHR = canManageHR(user);
  // Same roles as the endpoint, which enforces them.
  const showViews = hasAnyRole(user, ['super_admin', 'company_admin']);
  const showPayments = user.roles.some((role) =>
    ['company_admin', 'super_admin', 'accountant'].includes(role),
  );
  const t = messages.employees;

  let employees: EmployeeListItem[] = [];
  let employeeTotal = 0;
  let branches: BranchListItem[] = [];
  let error: string | null = null;

  try {
    const [employeeResult, branchResult] = await Promise.all([
      apiFetch<EmployeeListResponse>(
        '/api/employees?page=1&pageSize=100',
        {},
        token,
      ),
      apiFetch<BranchListItem[]>('/api/branches', {}, token),
    ]);
    employees = employeeResult.items;
    employeeTotal = employeeResult.total;
    branches = branchResult;
  } catch {
    error = t.errorLoad;
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.count, { count: employeeTotal })}
        meta={
          <Badge tone="brand" dot>
            {employeeTotal}
          </Badge>
        }
        actions={<CreateEmployeeDrawer branches={branches} />}
      />
      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}
      <Panel>
        <PanelHeader
          title={t.listTitle}
          description={t.listHint}
          actions={<Badge tone="neutral">{employeeTotal}</Badge>}
        />
        {employees.length === 0 ? (
          <EmptyState title={t.emptyTitle} hint={t.emptyHint} />
        ) : (
          <EmployeesTable
            employees={employees}
            branches={branches}
            showHR={showHR}
            showPayments={showPayments}
            showViews={showViews}
            locale={locale}
            messages={messages}
          />
        )}
      </Panel>
    </div>
  );
}
