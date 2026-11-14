import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { LeaveService } from './leave.service';

@Controller('leave')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  @Get('types')
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
    'accountant',
  )
  listTypes(@CurrentUser() user: AuthUser) {
    return this.leaveService.listTypes(user);
  }

  @Post('types')
  @Roles('hr_manager', 'company_admin', 'super_admin')
  createType(
    @Body(new ZodValidationPipe(createLeaveTypeSchema))
    input: CreateLeaveTypeInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.createType(input, user);
  }

  @Get('balances')
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
    'accountant',
  )
  balances(
    @Query(new ZodValidationPipe(leaveBalancesQuerySchema))
    query: LeaveBalancesQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.balances(user, query.employeeId);
  }

  @Get('requests')
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
    'accountant',
  )
  listRequests(
    @Query(new ZodValidationPipe(listLeaveQuerySchema))
    query: ListLeaveQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.listRequests(query, user);
  }

  @Post('requests')
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
  )
  createRequest(
    @Body(new ZodValidationPipe(createLeaveRequestSchema))
    input: CreateLeaveRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.createRequest(input, user);
  }

  @Post('requests/:id/decision')
  @Roles(
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
  )
  decide(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(decideRequestSchema))
    input: DecideRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.leaveService.decide(id, input, user);
  }
}
