import { Get, Post } from '@nestjs/common';
import {
  createOrganizationSchema,
  type CreateOrganizationInput,
} from '@nawba/shared';
import { CurrentUser, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody } from '../common/pipes/request-params';
import { OrganizationsService } from './organizations.service';

@ProtectedController('organizations')
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
  ) {}

  /**
   * Create a tenant through the global administration policy.
   * POST /api/organizations
   * Route policy accepts super_admin.
   * @see createOrganizationSchema for request body validation.
   */
  @Post()
  @Roles('super_admin')
  create(
    @ValidBody(createOrganizationSchema)
    input: CreateOrganizationInput,
  ) {
    return this.organizationsService.create(input);
  }

  /**
   * Enumerate tenants for platform administration.
   * GET /api/organizations
   * Route policy accepts super_admin.
   */
  @Get()
  @Roles('super_admin')
  findAll() {
    return this.organizationsService.findAll();
  }

  /**
   * Resolve the requested tenant subject to the caller’s scope.
   * GET /api/organizations/:id
   * Route policy accepts STAFF_ROLES.
   */
  @Get(':id')
  @Roles(...STAFF_ROLES)
  findOne(
    @UuidParam() organizationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationsService.findOne(organizationId, user);
  }
}
