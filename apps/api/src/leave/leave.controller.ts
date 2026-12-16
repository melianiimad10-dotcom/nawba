import { Get, Post } from '@nestjs/common';
import {
  createLeaveRequestSchema,
  createLeaveTypeSchema,
  decideRequestSchema,
  leaveBalancesQuerySchema,
  listLeaveQuerySchema,
  type CreateLeaveRequestInput,
  type CreateLeaveTypeInput,
  type DecideRequestInput,
  type LeaveBalancesQuery,
  type ListLeaveQuery,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, MANAGER_ROLES, ProtectedController, REQUESTER_ROLES, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { LeaveDecisionsService } from './leave-decisions.service';
import { LeaveService } from './leave.service';

@ProtectedController('leave')
export class LeaveController {
  constructor(
    private readonly leaveService: LeaveService,
    private readonly decisionsService: LeaveDecisionsService,
  ) {}

  /**
   * List leave categories available to the caller.
   * GET /api/leave/types
   * Route policy accepts ALL_ROLES.
   */
  @Get('types')
  @Roles(...ALL_ROLES)
  listTypes(@CurrentUser() user: AuthUser) {
    return this.leaveService.listTypes(user);
  }

  /**
   * Add a category to the organization’s leave policy.
   * POST /api/leave/types
   * Route policy accepts hr_manager, company_admin, super_admin.
   * @see createLeaveTypeSchema for request body validation.
   */
  @Post('types')
  @Roles('hr_manager', 'company_admin', 'super_admin')
  createType(
    @ValidBody(createLeaveTypeSchema)
    input: CreateLeaveTypeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.createType(input, user);
  }

  /**
   * Pass the optional employee selection to the balance access checks.
   * GET /api/leave/balances
   * Route policy accepts ALL_ROLES.
   * @see leaveBalancesQuerySchema for query parameter validation.
   */
  @Get('balances')
  @Roles(...ALL_ROLES)
  balances(
    @ValidQuery(leaveBalancesQuerySchema)
    query: LeaveBalancesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.balances(user, query.employeeId);
  }

  /**
   * Filter leave requests independently of leave balances.
   * GET /api/leave/requests
   * Route policy accepts ALL_ROLES.
   * @see listLeaveQuerySchema for query parameter validation.
   */
  @Get('requests')
  @Roles(...ALL_ROLES)
  listRequests(
    @ValidQuery(listLeaveQuerySchema)
    query: ListLeaveQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.listRequests(query, user);
  }

  /**
   * Submit a new leave period for approval.
   * POST /api/leave/requests
   * Route policy accepts REQUESTER_ROLES.
   * @see createLeaveRequestSchema for request body validation.
   */
  @Post('requests')
  @Roles(...REQUESTER_ROLES)
  createRequest(
    @ValidBody(createLeaveRequestSchema)
    input: CreateLeaveRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.createRequest(input, user);
  }

  /**
   * Delegate review and balance handling to the decision service.
   * POST /api/leave/requests/:id/decision
   * Route policy accepts MANAGER_ROLES.
   * @see decideRequestSchema for request body validation.
   */
  @Post('requests/:id/decision')
  @Roles(...MANAGER_ROLES)
  decide(
    @UuidParam() leaveRequestId: string,
    @ValidBody(decideRequestSchema)
    input: DecideRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.decisionsService.decide(leaveRequestId, input, user);
  }
}
