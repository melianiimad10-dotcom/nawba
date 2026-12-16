import type { UserListResponse } from '@nawba/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { UserActions } from './user-actions';

type UserAccount = UserListResponse['items'][number];

/** Localized role badges for one account. */
function RolesBadges({
  roles,
  messages,
}: {
  roles: string[];
  messages: Messages;
}) {
  return (
    <div className="role-badges">
      {roles.map((role) => (
        <Badge key={role} tone="brand">
          {messages.roles[role as keyof typeof messages.roles] ?? role}
        </Badge>
      ))}
    </div>
  );
}

/** One user account row with status, last login, and management action. */
function UserRow({
  account,
  callerRoles,
  timezone,
  locale,
  messages,
}: {
  account: UserAccount;
  callerRoles: string[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.users;
  return (
    <tr>
      <td>
        <div className="person">
          <Avatar name={account.fullName} size="sm" />
          <div>
            <p className="person-name">{account.fullName}</p>
            <p className="person-meta">
              {account.employee ? (
                <bdi>{account.employee.employeeNumber}</bdi>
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
        <RolesBadges roles={account.roles} messages={messages} />
      </td>
      <td>{account.branch?.name ?? messages.common.notAvailable}</td>
      <td>
        <Badge
          tone={account.status === 'active' ? 'success' : 'danger'}
          dot
        >
          {account.status === 'active' ? t.active : t.inactive}
        </Badge>
      </td>
      <td>
        {account.lastLoginAt
          ? formatDateTime(account.lastLoginAt, timezone, locale)
          : t.never}
      </td>
      <td>
        {account.roles.includes('super_admin') &&
        !callerRoles.includes('super_admin') ? (
          messages.common.notAvailable
        ) : (
          <UserActions user={account} />
        )}
      </td>
    </tr>
  );
}

/** Renders the organization user accounts directory table and management actions. */
export function UsersTablePanel({
  users,
  callerRoles,
  timezone,
  locale,
  messages,
}: {
  users: UserListResponse;
  callerRoles: string[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.users;
  return (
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
            <caption className="sr-only">{t.listTitle}</caption>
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
                <UserRow
                  key={account.id}
                  account={account}
                  callerRoles={callerRoles}
                  timezone={timezone}
                  locale={locale}
                  messages={messages}
                />
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
