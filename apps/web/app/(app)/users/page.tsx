import type {
  BranchListItem,
  EmployeeListResponse,
  UserListResponse,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageUsers } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { CreateUserDrawer } from './create-user-drawer';
import { UsersTablePanel } from './users-table-panel';

/** User account provisioning and role administration page. */
export default async function UsersPage() {
  const user = await requireUser();
  if (!canManageUsers(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.users;

  let users: UserListResponse = { items: [], total: 0, page: 1, pageSize: 100 };
  let branches: BranchListItem[] = [];
  let employees: EmployeeListResponse['items'] = [];
  let error: string | null = null;

  try {
    const [userResult, branchResult, employeeResult] = await Promise.all([
      apiFetch<UserListResponse>('/api/users?page=1&pageSize=100', {}, token),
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
        description={interpolate(t.count, { count: users.total })}
        meta={
          <Badge tone="brand" dot>
            {users.total}
          </Badge>
        }
        actions={<CreateUserDrawer branches={branches} employees={employees} />}
      />
      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}
      <UsersTablePanel
        users={users}
        callerRoles={user.roles}
        timezone={user.timezone}
        locale={locale}
        messages={messages}
      />
    </div>
  );
}
