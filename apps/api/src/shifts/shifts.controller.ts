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
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ShiftsService } from './shifts.service';

const SHIFT_READ_ROLES = [
  'super_admin',
  'company_admin',
  'branch_manager',
  'hr_manager',
  'accountant',
] as const;

const SHIFT_WRITE_ROLES = [
  'super_admin',
  'company_admin',
  'branch_manager',
  'hr_manager',
] as const;

@Controller('shifts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  @Get('assignments')
  @Roles(...SHIFT_READ_ROLES)
  listAssignments(
    @Query(new ZodValidationPipe(listShiftAssignmentsQuerySchema))
    query: ListShiftAssignmentsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.listAssignments(query, user);
  }

  @Post('assignments')
  @Roles(...SHIFT_WRITE_ROLES)
  assign(
    @Body(new ZodValidationPipe(assignShiftSchema))
    input: AssignShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.assign(input, user);
  }

  @Post('assignments/:id/end')
  @Roles(...SHIFT_WRITE_ROLES)
  endAssignment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.endAssignment(id, user);
  }

  @Get()
  @Roles(...SHIFT_READ_ROLES)
  list(
    @Query(new ZodValidationPipe(listShiftsQuerySchema))
    query: ListShiftsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.list(query, user);
  }

  @Post()
  @Roles(...SHIFT_WRITE_ROLES)
  create(
    @Body(new ZodValidationPipe(createShiftSchema))
    input: CreateShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.create(input, user);
  }

  @Patch(':id')
  @Roles(...SHIFT_WRITE_ROLES)
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateShiftSchema))
    input: UpdateShiftInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.shiftsService.update(id, input, user);
  }
}
