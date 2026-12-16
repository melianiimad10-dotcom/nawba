import { Get, Patch, Post } from '@nestjs/common';
import {
  createEmployeeSchema,
  listEmployeesQuerySchema,
  setEmployeeStatusSchema,
  transferEmployeeSchema,
  updateEmployeeSchema,
  type CreateEmployeeInput,
  type ListEmployeesQuery,
  type SetEmployeeStatusInput,
  type TransferEmployeeInput,
  type UpdateEmployeeInput,
} from '@nawba/shared';
import { CurrentUser, MANAGER_ROLES, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { EmployeesService } from './employees.service';

@ProtectedController('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  /**
   * Create an employee record under the manager’s scope.
   * POST /api/employees
   * Route policy accepts MANAGER_ROLES.
   * @see createEmployeeSchema for request body validation.
   */
  @Post()
  @Roles(...MANAGER_ROLES)
  create(
    @ValidBody(createEmployeeSchema)
    input: CreateEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.create(input, user);
  }

  /**
   * Search the employee directory with validated filters.
   * GET /api/employees
   * Route policy accepts MANAGER_ROLES.
   * @see listEmployeesQuerySchema for query parameter validation.
   */
  @Get()
  @Roles(...MANAGER_ROLES)
  findAll(
    @ValidQuery(listEmployeesQuerySchema)
    query: ListEmployeesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.findAll(query, user);
  }

  /**
   * Patch personnel details separately from a branch transfer.
   * PATCH /api/employees/:id
   * Route policy accepts MANAGER_ROLES.
   * @see updateEmployeeSchema for request body validation.
   */
  @Patch(':id')
  @Roles(...MANAGER_ROLES)
  update(
    @UuidParam() id: string,
    @ValidBody(updateEmployeeSchema)
    input: UpdateEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.update(id, input, user);
  }

  /**
   * Move the employee through the dedicated transfer workflow.
   * POST /api/employees/:id/transfer
   * Route policy accepts MANAGER_ROLES.
   * @see transferEmployeeSchema for request body validation.
   */
  @Post(':id/transfer')
  @Roles(...MANAGER_ROLES)
  transfer(
    @UuidParam() id: string,
    @ValidBody(transferEmployeeSchema)
    input: TransferEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.transfer(id, input, user);
  }

  /**
   * Change employment status independently of account activation.
   * POST /api/employees/:id/status
   * Route policy accepts MANAGER_ROLES.
   * @see setEmployeeStatusSchema for request body validation.
   */
  @Post(':id/status')
  @Roles(...MANAGER_ROLES)
  setStatus(
    @UuidParam() id: string,
    @ValidBody(setEmployeeStatusSchema)
    input: SetEmployeeStatusInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.setStatus(id, input, user);
  }

  /**
   * Allow employees to request their own record through the scoped lookup.
   * GET /api/employees/:id
   * Route policy accepts MANAGER_ROLES, employee.
   */
  @Get(':id')
  @Roles(...MANAGER_ROLES, 'employee')
  findOne(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.findOne(id, user);
  }
}
