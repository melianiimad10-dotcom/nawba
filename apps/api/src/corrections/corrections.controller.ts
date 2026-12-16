import { Get, Post } from '@nestjs/common';
import {
  createCorrectionSchema,
  decideRequestSchema,
  listCorrectionsQuerySchema,
  type CreateCorrectionInput,
  type DecideRequestInput,
  type ListCorrectionsQuery,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, MANAGER_ROLES, ProtectedController, REQUESTER_ROLES, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { CorrectionsService } from './corrections.service';

@ProtectedController('attendance/corrections')
export class CorrectionsController {
  constructor(
    private readonly correctionsService: CorrectionsService,
  ) {}

  /**
   * Submit an attendance adjustment for review.
   * POST /api/attendance/corrections
   * Route policy accepts REQUESTER_ROLES.
   * @see createCorrectionSchema for request body validation.
   */
  @Post()
  @Roles(...REQUESTER_ROLES)
  create(
    @ValidBody(createCorrectionSchema)
    input: CreateCorrectionInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.correctionsService.create(input, user);
  }

  /**
   * List correction requests within the caller’s access scope.
   * GET /api/attendance/corrections
   * Route policy accepts ALL_ROLES.
   * @see listCorrectionsQuerySchema for query parameter validation.
   */
  @Get()
  @Roles(...ALL_ROLES)
  list(
    @ValidQuery(listCorrectionsQuerySchema)
    query: ListCorrectionsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.correctionsService.list(query, user);
  }

  /**
   * Apply a review decision to the adjustment identified in the path.
   * POST /api/attendance/corrections/:id/decision
   * Route policy accepts MANAGER_ROLES.
   * @see decideRequestSchema for request body validation.
   */
  @Post(':id/decision')
  @Roles(...MANAGER_ROLES)
  decide(
    @UuidParam() adjustmentId: string,
    @ValidBody(decideRequestSchema)
    input: DecideRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.correctionsService.decide(adjustmentId, input, user);
  }
}
