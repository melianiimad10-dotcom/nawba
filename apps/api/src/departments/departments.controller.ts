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
  createDepartmentSchema,
  updateDepartmentSchema,
  type CreateDepartmentInput,
  type UpdateDepartmentInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DepartmentsService } from './departments.service';

@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DepartmentsController {
  constructor(
    private readonly departmentsService: DepartmentsService,
  ) {}

  @Post()
  @Roles('super_admin', 'company_admin', 'branch_manager')
  create(
    @Body(new ZodValidationPipe(createDepartmentSchema))
    input: CreateDepartmentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.create(input, user);
  }

  @Get()
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant')
  findAll(
    @Query('branchId', new ParseUUIDPipe()) branchId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.findAll(branchId, user);
  }

  @Get(':id')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles('super_admin', 'company_admin', 'branch_manager')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateDepartmentSchema))
    input: UpdateDepartmentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.departmentsService.update(id, input, user);
  }
}
