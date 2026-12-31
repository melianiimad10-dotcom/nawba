import type { NotificationDto, PagedResult } from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadFailed } from '@/components/ui/load-failed';
import { PageHeader } from '@/components/ui/page-header';
import { Pager, pageOf } from '@/components/ui/pager';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken, requireUser } from '@/lib/session';
import { MarkAllReadButton } from '../me/mark-all-read-button';
import { NotificationList } from './notification-list';

/** Everything Nawba told this account, read or not, newest first. */
export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [user, token, { locale, messages }, params] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  const t = messages.me;
  const page = pageOf(params.page);
  const list = await apiFetch<PagedResult<NotificationDto>>(
    `/api/notifications?page=${page}&pageSize=20`,
    {},
    token,
  ).catch(() => null);
  return (
    <div className="stack">
      <PageHeader
        title={messages.nav.notifications}
        description={messages.nav.notificationsHint}
        actions={list?.items.some(({ readAt }) => !readAt) ? <MarkAllReadButton /> : undefined}
      />
      {!list ? (
        <LoadFailed />
      ) : list.items.length === 0 ? (
        <Panel>
          <EmptyState title={t.noNotifications} />
        </Panel>
      ) : (
        <NotificationList items={list.items} user={user} locale={locale} messages={messages} />
      )}
      {list ? <Pager path="/notifications" page={page} list={list} messages={messages} /> : null}
    </div>
  );
}
