import type { AuthenticatedUser, NotificationDto, PagedResult } from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { ButtonLink } from '@/components/ui/button-link';
import { NotificationList } from '../notifications/notification-list';
import type { Locale, Messages } from '@/lib/i18n/types';
import { MarkAllReadButton } from './mark-all-read-button';

/** Renders unread self-service notifications with a bulk mark-read action. */
export function MeNotificationsPanel({
  notifications,
  user,
  locale,
  messages,
}: {
  notifications: PagedResult<NotificationDto>;
  user: AuthenticatedUser;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.me;
  return (
    <Panel>
      <PanelHeader
        title={t.notificationsTitle}
        description={t.notificationsHint}
        actions={
          <>
            <ButtonLink size="sm" href="/notifications">
              {messages.nav.notifications}
            </ButtonLink>
            {notifications.items.length > 0 ? <MarkAllReadButton /> : null}
          </>
        }
      />
      {notifications.items.length === 0 ? (
        <EmptyState title={t.noNotifications} />
      ) : (
        <NotificationList
          personal
          items={notifications.items}
          user={user}
          messages={messages}
          locale={locale}
        />
      )}
    </Panel>
  );
}
