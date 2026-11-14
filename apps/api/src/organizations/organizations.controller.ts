import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  createOrganizationSchema,
  type CreateOrganizationInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OrganizationsService } from './organizations.service';

@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Post()
  @Roles('super_admin')
  create(
    @Body(new ZodValidationPipe(createOrganizationSchema))
    input: CreateOrganizationInput,
  ) {
    return this.organizationsService.create(input);
  }

  @Get()
  @Roles('super_admin')
  findAll() {
    return this.organizationsService.findAll();
  }

  @Get(':id')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationsService.findOne(id, user);
  }
}
