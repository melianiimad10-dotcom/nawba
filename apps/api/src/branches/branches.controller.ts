import { Get, Patch, Post } from '@nestjs/common';
import {
  createBranchSchema,
  listBranchesQuerySchema,
  updateBranchSchema,
  type CreateBranchInput,
  type ListBranchesQuery,
  type UpdateBranchInput,
} from '@nawba/shared';
import { ADMIN_ROLES, CurrentUser, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { BranchesService } from './branches.service';

@ProtectedController('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  /**
   * Register a branch under the organization specified in the body.
   * POST /api/branches
   * Route policy accepts ADMIN_ROLES.
   * @see createBranchSchema for request body validation.
   */
  @Post()
  @Roles(...ADMIN_ROLES)
  create(
    @ValidBody(createBranchSchema) input: CreateBranchInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.create(input, user);
  }

  /**
   * Default the directory to the caller’s organization when no filter is supplied.
   * GET /api/branches
   * Route policy accepts STAFF_ROLES.
   * @see listBranchesQuerySchema for query parameter validation.
   */
  @Get()
  @Roles(...STAFF_ROLES)
  findAll(
    @ValidQuery(listBranchesQuerySchema)
    query: ListBranchesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.findAll(
      query.organizationId ?? user.organizationId,
      user,
    );
  }

  /**
   * Resolve a branch by ID within the caller’s scope.
   * GET /api/branches/:id
   * Route policy accepts STAFF_ROLES.
   */
  @Get(':id')
  @Roles(...STAFF_ROLES)
  findOne(
    @UuidParam() branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.findOne(branchId, user);
  }

  /**
   * Patch branch details without changing its parent organization.
   * PATCH /api/branches/:id
   * Route policy accepts ADMIN_ROLES.
   * @see updateBranchSchema for request body validation.
   */
  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  update(
    @UuidParam() id: string,
    @ValidBody(updateBranchSchema)
    input: UpdateBranchInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.update(id, input, user);
  }
}
