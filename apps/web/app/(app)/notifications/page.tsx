import type { NotificationDto, PagedResult } from '@nawba/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadFailed } from '@/components/ui/load-failed';
import { PageHeader } from '@/components/ui/page-header';
import { Pager, pageOf } from '@/components/ui/pager';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import { buildNavItems } from '@/lib/navigation';
import { getSessionToken, requireUser } from '@/lib/session';
import { MarkAllReadButton } from '../me/mark-all-read-button';
import { describe } from './describe';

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
  const reachable = new Set(buildNavItems(user, messages.nav, locale).map(({ href }) => href));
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
        <ul className="me-notifications">
          {list.items.map((item) => {
            const title =
              t.notificationKinds[item.kind as keyof typeof t.notificationKinds] ?? item.kind;
            const { detail, href } = describe(item, locale, (date) =>
              formatDate(date, 'UTC', locale),
            );
            const open = href && reachable.has(href.split('?')[0]);
            return (
              <li className="me-notification" key={item.id}>
                {item.readAt ? null : <span className="me-notification-dot" aria-hidden="true" />}
                <div>
                  <p className="me-notification-kind">
                    {open ? <Link href={href}>{title}</Link> : title}{' '}
                    {item.readAt ? null : <Badge tone="brand">{messages.nav.unread}</Badge>}
                  </p>
                  {detail ? <p>{detail}</p> : null}
                  <p className="muted">{formatDateTime(item.createdAt, user.timezone, locale)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list ? <Pager path="/notifications" page={page} list={list} messages={messages} /> : null}
    </div>
  );
}
