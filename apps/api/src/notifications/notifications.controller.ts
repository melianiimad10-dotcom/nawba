import { Get, Post } from '@nestjs/common';
import {
  notificationQuerySchema,
  type NotificationQuery,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidQuery } from '../common/pipes/request-params';
import { NotificationsService } from './notifications.service';

@ProtectedController('notifications')
@Roles(...ALL_ROLES)
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Page through the signed-in recipient’s notifications.
   * GET /api/notifications
   * Route policy accepts ALL_ROLES.
   * @see notificationQuerySchema for query parameter validation.
   */
  @Get()
  list(
    @ValidQuery(notificationQuerySchema)
    query: NotificationQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notificationsService.list(user, query);
  }

  /**
   * Wrap the unread total in the object expected by the navigation badge.
   * GET /api/notifications/unread-count
   * Route policy accepts ALL_ROLES.
   */
  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notificationsService
      .unreadCount(user)
      .then((count) => ({ count }));
  }

  /**
   * Acknowledge the caller’s inbox without accepting a recipient ID.
   * POST /api/notifications/read-all
   * Route policy accepts ALL_ROLES.
   */
  @Post('read-all')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markAllRead(user);
  }

  /**
   * Mark a single notification for the current recipient.
   * POST /api/notifications/:id/read
   * Route policy accepts ALL_ROLES.
   */
  @Post(':id/read')
  markRead(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notificationsService.markRead(user, id);
  }
}
