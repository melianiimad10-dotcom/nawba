import { Get, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  createDepartmentSchema,
  updateDepartmentSchema,
  type CreateDepartmentInput,
  type UpdateDepartmentInput,
} from '@nawba/shared';
import { CurrentUser, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody } from '../common/pipes/request-params';
import { DepartmentsService } from './departments.service';

@ProtectedController('departments')
export class DepartmentsController {
  constructor(
    private readonly departmentsService: DepartmentsService,
  ) {}

  /**
   * Create a department within a branch.
   * POST /api/departments
   * Route policy accepts super_admin, company_admin, branch_manager.
   * @see createDepartmentSchema for request body validation.
   */
  @Post()
  @Roles('super_admin', 'company_admin', 'branch_manager')
  create(
    @ValidBody(createDepartmentSchema)
    input: CreateDepartmentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.create(input, user);
  }

  /**
   * Require a branch filter so the directory cannot span branches by accident.
   * GET /api/departments
   * Route policy accepts STAFF_ROLES.
   */
  @Get()
  @Roles(...STAFF_ROLES)
  findAll(
    @Query('branchId', new ParseUUIDPipe()) branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.findAll(branchId, user);
  }

  /**
   * Look up one department independently of the directory filter.
   * GET /api/departments/:id
   * Route policy accepts STAFF_ROLES.
   */
  @Get(':id')
  @Roles(...STAFF_ROLES)
  findOne(
    @UuidParam() departmentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.findOne(departmentId, user);
  }

  /**
   * Apply a partial department update to the resource named in the path.
   * PATCH /api/departments/:id
   * Route policy accepts super_admin, company_admin, branch_manager.
   * @see updateDepartmentSchema for request body validation.
   */
  @Patch(':id')
  @Roles('super_admin', 'company_admin', 'branch_manager')
  update(
    @UuidParam() id: string,
    @ValidBody(updateDepartmentSchema)
    input: UpdateDepartmentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.update(id, input, user);
  }
}

