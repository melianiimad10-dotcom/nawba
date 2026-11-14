import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { EmployeesService } from './employees.service';

const EMPLOYEE_WRITE_ROLES = [
  'super_admin',
  'company_admin',
  'branch_manager',
  'hr_manager',
] as const;

@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  @Roles(...EMPLOYEE_WRITE_ROLES)
  create(
    @Body(new ZodValidationPipe(createEmployeeSchema))
    input: CreateEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.create(input, user);
  }

  @Get()
  @Roles(...EMPLOYEE_WRITE_ROLES)
  findAll(
    @Query(new ZodValidationPipe(listEmployeesQuerySchema))
    query: ListEmployeesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.findAll(query, user);
  }

  @Patch(':id')
  @Roles(...EMPLOYEE_WRITE_ROLES)
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateEmployeeSchema))
    input: UpdateEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.update(id, input, user);
  }

  @Post(':id/transfer')
  @Roles(...EMPLOYEE_WRITE_ROLES)
  transfer(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(transferEmployeeSchema))
    input: TransferEmployeeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.transfer(id, input, user);
  }

  @Post(':id/status')
  @Roles(...EMPLOYEE_WRITE_ROLES)
  setStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(setEmployeeStatusSchema))
    input: SetEmployeeStatusInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.setStatus(id, input, user);
  }

  @Get(':id')
  @Roles(...EMPLOYEE_WRITE_ROLES, 'employee')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employeesService.findOne(id, user);
  }
}
