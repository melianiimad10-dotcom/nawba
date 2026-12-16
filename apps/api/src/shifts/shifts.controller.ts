import { Get, Patch, Post } from '@nestjs/common';
import {
  assignShiftSchema,
  createShiftSchema,
  listShiftAssignmentsQuerySchema,
  listShiftsQuerySchema,
  updateShiftSchema,
  type AssignShiftInput,
  type CreateShiftInput,
  type ListShiftAssignmentsQuery,
  type ListShiftsQuery,
  type UpdateShiftInput,
} from '@nawba/shared';
import { CurrentUser, MANAGER_ROLES, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { ShiftAssignmentsService } from './shift-assignments.service';
import { ShiftsService } from './shifts.service';

@ProtectedController('shifts')
export class ShiftsController {
  constructor(
    private readonly shiftsService: ShiftsService,
    private readonly assignmentsService: ShiftAssignmentsService,
  ) {}

  /**
   * List assignments separately from reusable shift definitions.
   * GET /api/shifts/assignments
   * Route policy accepts STAFF_ROLES.
   * @see listShiftAssignmentsQuerySchema for query parameter validation.
   */
  @Get('assignments')
  @Roles(...STAFF_ROLES)
  listAssignments(
    @ValidQuery(listShiftAssignmentsQuerySchema)
    query: ListShiftAssignmentsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assignmentsService.listAssignments(query, user);
  }

  /**
   * Associate an employee with a shift for the specified period.
   * POST /api/shifts/assignments
   * Route policy accepts MANAGER_ROLES.
   * @see assignShiftSchema for request body validation.
   */
  @Post('assignments')
  @Roles(...MANAGER_ROLES)
  assign(
    @ValidBody(assignShiftSchema)
    input: AssignShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assignmentsService.assign(input, user);
  }

  /**
   * End an assignment without deleting the shift definition.
   * POST /api/shifts/assignments/:id/end
   * Route policy accepts MANAGER_ROLES.
   */
  @Post('assignments/:id/end')
  @Roles(...MANAGER_ROLES)
  endAssignment(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assignmentsService.endAssignment(id, user);
  }

  /**
   * List shift definitions using the validated directory filters.
   * GET /api/shifts
   * Route policy accepts STAFF_ROLES.
   * @see listShiftsQuerySchema for query parameter validation.
   */
  @Get()
  @Roles(...STAFF_ROLES)
  list(
    @ValidQuery(listShiftsQuerySchema)
    query: ListShiftsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.list(query, user);
  }

  /**
   * Define a reusable shift independently of its employee assignments.
   * POST /api/shifts
   * Route policy accepts MANAGER_ROLES.
   * @see createShiftSchema for request body validation.
   */
  @Post()
  @Roles(...MANAGER_ROLES)
  create(
    @ValidBody(createShiftSchema)
    input: CreateShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.create(input, user);
  }

  /**
   * Change the definition identified by the shift UUID.
   * PATCH /api/shifts/:id
   * Route policy accepts MANAGER_ROLES.
   * @see updateShiftSchema for request body validation.
   */
  @Patch(':id')
  @Roles(...MANAGER_ROLES)
  update(
    @UuidParam() id: string,
    @ValidBody(updateShiftSchema)
    input: UpdateShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.update(id, input, user);
  }
}
