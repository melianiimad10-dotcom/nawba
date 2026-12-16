import type {
  NotificationDto,
  PagedResult,
} from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';
import { MarkAllReadButton } from './mark-all-read-button';

/** Renders unread self-service notifications with a bulk mark-read action. */
export function MeNotificationsPanel({
  notifications,
  timezone,
  locale,
  messages,
}: {
  notifications: PagedResult<NotificationDto>;
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.me;
  return (
    <Panel>
      <PanelHeader
        title={t.notificationsTitle}
        description={t.notificationsHint}
        actions={<MarkAllReadButton />}
      />
      {notifications.items.length === 0 ? (
        <EmptyState title={t.noNotifications} />
      ) : (
        <ul className="me-notifications">
          {notifications.items.map((notification) => {
            const kind =
              t.notificationKinds[
                notification.kind as keyof typeof t.notificationKinds
              ] ?? notification.kind;
            return (
              <li className="me-notification" key={notification.id}>
                <span className="me-notification-dot" aria-hidden="true" />
                <div>
                  <p className="me-notification-kind">{kind}</p>
                  <p className="muted">
                    {formatDateTime(notification.createdAt, timezone, locale)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
