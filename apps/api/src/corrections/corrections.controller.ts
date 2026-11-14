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
  createCorrectionSchema,
  decideRequestSchema,
  listCorrectionsQuerySchema,
  type CreateCorrectionInput,
  type DecideRequestInput,
  type ListCorrectionsQuery,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CorrectionsService } from './corrections.service';

@Controller('attendance/corrections')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CorrectionsController {
  constructor(
    private readonly correctionsService: CorrectionsService,
  ) {}

  @Post()
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
  )
  create(
    @Body(new ZodValidationPipe(createCorrectionSchema))
    input: CreateCorrectionInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.correctionsService.create(input, user);
  }

  @Get()
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
    'accountant',
  )
  list(
    @Query(new ZodValidationPipe(listCorrectionsQuerySchema))
    query: ListCorrectionsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.correctionsService.list(query, user);
  }

  @Post(':id/decision')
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
    return this.correctionsService.decide(id, input, user);
  }
}
