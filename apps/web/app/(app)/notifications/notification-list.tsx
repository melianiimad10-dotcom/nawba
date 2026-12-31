import type { AuthenticatedUser, NotificationDto } from '@nawba/shared';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime } from '@/lib/format';
import { buildNavItems } from '@/lib/navigation';
import type { Locale, Messages } from '@/lib/i18n/types';
import { describe } from './describe';

export function NotificationList({
  items,
  user,
  locale,
  messages,
  personal = false,
}: {
  items: NotificationDto[];
  user: AuthenticatedUser;
  locale: Locale;
  messages: Messages;
  personal?: boolean;
}) {
  const t = messages.me;
  const reachable = new Set(buildNavItems(user, messages.nav, locale).map(({ href }) => href));
  return (
    <ul className="me-notifications">
      {items.map((item) => {
        const title =
          t.notificationKinds[item.kind as keyof typeof t.notificationKinds] ?? item.kind;
        const { detail, href } = describe(item, locale, (date) => formatDate(date, 'UTC', locale));
        const open = href && !(personal && href === '/me') && reachable.has(href.split('?')[0]);
        return (
          <li className="me-notification" key={item.id}>
            {item.readAt ? null : <span className="me-notification-dot" aria-hidden="true" />}
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <p className="me-notification-kind">
                {open ? <Link href={href}>{title}</Link> : title}{' '}
                {item.readAt ? null : <Badge tone="brand">{messages.nav.unread}</Badge>}
              </p>
              {detail ? (
                <p>
                  <bdi>{detail}</bdi>
                </p>
              ) : null}
              <p className="muted">{formatDateTime(item.createdAt, user.timezone, locale)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
