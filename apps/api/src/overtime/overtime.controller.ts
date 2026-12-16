import { Get, Post } from '@nestjs/common';
import {
  createOvertimeRequestSchema,
  decideRequestSchema,
  listOvertimeQuerySchema,
  type CreateOvertimeRequestInput,
  type DecideRequestInput,
  type ListOvertimeQuery,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, MANAGER_ROLES, ProtectedController, REQUESTER_ROLES, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { OvertimeService } from './overtime.service';

@ProtectedController('overtime')
export class OvertimeController {
  constructor(private readonly overtimeService: OvertimeService) {}

  /**
   * List overtime requests visible to the caller.
   * GET /api/overtime/requests
   * Route policy accepts ALL_ROLES.
   * @see listOvertimeQuerySchema for query parameter validation.
   */
  @Get('requests')
  @Roles(...ALL_ROLES)
  listRequests(
    @ValidQuery(listOvertimeQuerySchema)
    query: ListOvertimeQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overtimeService.listRequests(query, user);
  }

  /**
   * Submit overtime for review without granting decision privileges.
   * POST /api/overtime/requests
   * Route policy accepts REQUESTER_ROLES.
   * @see createOvertimeRequestSchema for request body validation.
   */
  @Post('requests')
  @Roles(...REQUESTER_ROLES)
  createRequest(
    @ValidBody(createOvertimeRequestSchema)
    input: CreateOvertimeRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overtimeService.createRequest(input, user);
  }

  /**
   * Record the manager’s decision against a specific overtime request.
   * POST /api/overtime/requests/:id/decision
   * Route policy accepts MANAGER_ROLES.
   * @see decideRequestSchema for request body validation.
   */
  @Post('requests/:id/decision')
  @Roles(...MANAGER_ROLES)
  decide(
    @UuidParam() overtimeRequestId: string,
    @ValidBody(decideRequestSchema)
    input: DecideRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overtimeService.decide(overtimeRequestId, input, user);
  }
}
