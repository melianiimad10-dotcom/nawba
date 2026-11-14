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
  createBranchSchema,
  listBranchesQuerySchema,
  updateBranchSchema,
  type CreateBranchInput,
  type ListBranchesQuery,
  type UpdateBranchInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { BranchesService } from './branches.service';

@Controller('branches')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Post()
  @Roles('super_admin', 'company_admin')
  create(
    @Body(new ZodValidationPipe(createBranchSchema)) input: CreateBranchInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.create(input, user);
  }

  @Get()
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant')
  findAll(
    @Query(new ZodValidationPipe(listBranchesQuerySchema))
    query: ListBranchesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.findAll(
      query.organizationId ?? user.organizationId,
      user,
    );
  }

  @Get(':id')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.findOne(id, user);
  }

  @Patch(':id')
  @Roles('super_admin', 'company_admin')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateBranchSchema))
    input: UpdateBranchInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branchesService.update(id, input, user);
  }
}
