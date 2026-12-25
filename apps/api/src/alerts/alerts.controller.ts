import { Get, Post } from '@nestjs/common';
import {
  alertPeriodSchema,
  alertsQuerySchema,
  reviewAlertSchema,
  type AlertPeriod,
  type AlertsQuery,
  type ReviewAlertInput,
} from '@nawba/shared';
import {
  ALL_ROLES,
  CurrentUser,
  MANAGER_ROLES,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { AlertsService } from './alerts.service';

/** Questions about doubtful punches. Reading or answering one blocks nothing. */
@ProtectedController('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  /** GET /api/alerts?from&to&branchId */
  @Get()
  @Roles(...MANAGER_ROLES)
  list(@ValidQuery(alertsQuerySchema) query: AlertsQuery, @CurrentUser() user: AuthUser) {
    return this.alerts.list(query, user);
  }

  /** Alerts about the caller. GET /api/alerts/mine?from&to */
  @Get('mine')
  @Roles(...ALL_ROLES)
  mine(@ValidQuery(alertPeriodSchema) period: AlertPeriod, @CurrentUser() user: AuthUser) {
    return this.alerts.mine(period, user);
  }

  /** Conclude once, with a note. POST /api/alerts/review */
  @Post('review')
  @Roles(...MANAGER_ROLES)
  review(@ValidBody(reviewAlertSchema) input: ReviewAlertInput, @CurrentUser() user: AuthUser) {
    return this.alerts.review(input, user);
  }
}
