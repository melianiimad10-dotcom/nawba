import type {
  BranchListItem,
  EmployeeListItem,
  EmployeeListResponse,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canViewEmployeeDirectory } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { CreateEmployeeDrawer } from './create-employee-drawer';
import { EmployeeActions } from './employee-actions';
import Link from 'next/link';
import { payrollCopy } from '../payroll/copy';

function employeeStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'terminated') return 'danger';
  return 'neutral';
}

export default async function EmployeesPage() {
  const user = await requireUser();
  if (!canViewEmployeeDirectory(user)) {
    redirect('/dashboard');
  }
  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const showPayments = user.roles.some(role => ['company_admin', 'super_admin', 'accountant'].includes(role));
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

  const typeLabels: Record<string, string> = t.types;

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.count, {
          count: employeeTotal,
        })}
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
          <TableWrap>
            <Table>
              <caption className="sr-only">
                {t.listTitle}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{messages.table.employee}</th>
                  <th scope="col">{t.fields.branch}</th>
                  <th scope="col">{t.fields.department}</th>
                  <th scope="col">{t.fields.jobTitle}</th>
                  <th scope="col">
                    {t.fields.employmentType}
                  </th>
                  <th scope="col">{t.fields.status}</th>
                  <th scope="col">{messages.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => {
                  const statusLabel =
                    employee.status === 'active'
                      ? t.active
                      : employee.status === 'suspended'
                        ? t.statusSuspended
                        : employee.status === 'terminated'
                          ? t.statusTerminated
                          : employee.status;

                  return (
                    <tr key={employee.id}>
                      <td>
                        <div className="person">
                          <Avatar
                            name={employee.fullName}
                            size="sm"
                          />
                          <div>
                            <p className="person-name">
                              {employee.fullName}
                            </p>
                            <p className="person-meta">
                              <bdi>
                                {employee.employeeNumber}
                              </bdi>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>{employee.branch.name}</td>
                      <td>
                        {employee.department?.name ??
                          messages.common.notAvailable}
                      </td>
                      <td>
                        {employee.jobTitle ??
                          messages.common.notAvailable}
                      </td>
                      <td>
                        {typeLabels[employee.employmentType] ??
                          employee.employmentType}
                      </td>
                      <td>
                        <Badge
                          tone={employeeStatusTone(
                            employee.status,
                          )}
                          dot
                        >
                          {statusLabel}
                        </Badge>
                      </td>
                      <td>
                        <EmployeeActions
                          employee={employee}
                          branches={branches}
                        />
                        {showPayments && <Link href={'/employees/' + employee.id + '/payments'}>{payrollCopy[locale].history}</Link>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
