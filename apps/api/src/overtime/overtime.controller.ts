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
  createOvertimeRequestSchema,
  decideRequestSchema,
  listOvertimeQuerySchema,
  type CreateOvertimeRequestInput,
  type DecideRequestInput,
  type ListOvertimeQuery,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OvertimeService } from './overtime.service';

@Controller('overtime')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OvertimeController {
  constructor(private readonly overtimeService: OvertimeService) {}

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
    @Query(new ZodValidationPipe(listOvertimeQuerySchema))
    query: ListOvertimeQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overtimeService.listRequests(query, user);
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
    @Body(new ZodValidationPipe(createOvertimeRequestSchema))
    input: CreateOvertimeRequestInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overtimeService.createRequest(input, user);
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
    return this.overtimeService.decide(id, input, user);
  }
}
