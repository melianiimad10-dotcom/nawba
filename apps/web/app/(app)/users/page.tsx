import type {
  BranchListItem,
  EmployeeListResponse,
  UserListResponse,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageUsers } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { CreateUserDrawer } from './create-user-drawer';
import { UserActions } from './user-actions';

export default async function UsersPage() {
  const user = await requireUser();

  if (!canManageUsers(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.users;

  let users: UserListResponse = {
    items: [],
    total: 0,
    page: 1,
    pageSize: 100,
  };
  let branches: BranchListItem[] = [];
  let employees: EmployeeListResponse['items'] = [];
  let error: string | null = null;

  try {
    const [userResult, branchResult, employeeResult] =
      await Promise.all([
        apiFetch<UserListResponse>(
          '/api/users?page=1&pageSize=100',
          {},
          token,
        ),
        apiFetch<BranchListItem[]>('/api/branches', {}, token),
        apiFetch<EmployeeListResponse>(
          '/api/employees?page=1&pageSize=100',
          {},
          token,
        ),
      ]);

    users = userResult;
    branches = branchResult;
    employees = employeeResult.items;
  } catch {
    error = t.errorLoad;
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.count, {
          count: users.total,
        })}
        meta={
          <Badge tone="brand" dot>
            {users.total}
          </Badge>
        }
        actions={
          <CreateUserDrawer
            branches={branches}
            employees={employees}
          />
        }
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
          actions={<Badge tone="neutral">{users.total}</Badge>}
        />

        {users.items.length === 0 ? (
          <EmptyState title={t.emptyTitle} hint={t.emptyHint} />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">
                {t.listTitle}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t.fullName}</th>
                  <th scope="col">{t.email}</th>
                  <th scope="col">{t.roles}</th>
                  <th scope="col">{t.branch}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.lastLogin}</th>
                  <th scope="col">{messages.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {users.items.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <div className="person">
                        <Avatar
                          name={account.fullName}
                          size="sm"
                        />
                        <div>
                          <p className="person-name">
                            {account.fullName}
                          </p>
                          <p className="person-meta">
                            {account.employee ? (
                              <bdi>
                                {account.employee.employeeNumber}
                              </bdi>
                            ) : (
                              t.unlinked
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <bdi>{account.email}</bdi>
                    </td>
                    <td>
                      <div className="role-badges">
                        {account.roles.map((role) => (
                          <Badge key={role} tone="brand">
                            {messages.roles[
                              role as keyof typeof messages.roles
                            ] ?? role}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td>
                      {account.branch?.name ??
                        messages.common.notAvailable}
                    </td>
                    <td>
                      <Badge
                        tone={
                          account.status === 'active'
                            ? 'success'
                            : 'danger'
                        }
                        dot
                      >
                        {account.status === 'active'
                          ? t.active
                          : t.inactive}
                      </Badge>
                    </td>
                    <td>
                      {account.lastLoginAt
                        ? formatDateTime(
                            account.lastLoginAt,
                            user.timezone,
                            locale,
                          )
                        : t.never}
                    </td>
                    <td>
                      {account.roles.includes('super_admin') && !user.roles.includes('super_admin')
                        ? messages.common.notAvailable
                        : <UserActions user={account} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
