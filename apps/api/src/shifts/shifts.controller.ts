import { Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  applyRotaSchema,
  assignShiftSchema,
  createShiftSchema,
  fairnessQuerySchema,
  listShiftAssignmentsQuerySchema,
  listShiftsQuerySchema,
  rotaRequestSchema,
  updateShiftSchema,
  type ApplyRotaInput,
  type AssignShiftInput,
  type CreateShiftInput,
  type FairnessQuery,
  type ListShiftAssignmentsQuery,
  type ListShiftsQuery,
  type RotaRequest,
  type UpdateShiftInput,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, MANAGER_ROLES, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { FairnessService } from './fairness.service';
import { RotaService } from './rota.service';
import { ShiftAssignmentsService } from './shift-assignments.service';
import { ShiftsService } from './shifts.service';

@ProtectedController('shifts')
export class ShiftsController {
  constructor(
    private readonly shiftsService: ShiftsService,
    private readonly assignmentsService: ShiftAssignmentsService,
    private readonly fairness: FairnessService,
    private readonly rota: RotaService,
  ) {}

  /** Nights and weekends of each person in a branch. GET /api/shifts/fairness */
  @Get('fairness')
  @Roles(...MANAGER_ROLES)
  branchFairness(
    @ValidQuery(fairnessQuerySchema) query: FairnessQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fairness.forBranch(query.branchId, user);
  }

  /** The caller's own share, without any colleague's name. GET /api/shifts/fairness/mine */
  @Get('fairness/mine')
  @Roles(...ALL_ROLES)
  myFairness(@CurrentUser() user: AuthUser) {
    return this.fairness.forSelf(user);
  }

  /** Propose a rota without writing anything. POST /api/shifts/rota/preview */
  @Post('rota/preview')
  @HttpCode(200)
  @Roles(...MANAGER_ROLES)
  previewRota(
    @ValidBody(rotaRequestSchema) input: RotaRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rota.preview(input, user);
  }

  /** Write the rota that was read. POST /api/shifts/rota/apply */
  @Post('rota/apply')
  @Roles(...MANAGER_ROLES)
  applyRota(
    @ValidBody(applyRotaSchema) input: ApplyRotaInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rota.apply(input, user);
  }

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
