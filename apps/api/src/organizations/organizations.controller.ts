import { Get, Post, Put } from '@nestjs/common';
import {
  createOrganizationSchema,
  organizationKindSchema,
  type CreateOrganizationInput,
  type OrganizationKindInput,
} from '@nawba/shared';
import { ADMIN_ROLES, CurrentUser, ProtectedController, Roles, STAFF_ROLES, type AuthUser } from '../common/auth';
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
   * Company, school, restaurant or factory, for the caller's own organization.
   * PUT /api/organizations/kind
   * Route policy accepts ADMIN_ROLES.
   */
  @Put('kind')
  @Roles(...ADMIN_ROLES)
  setKind(
    @ValidBody(organizationKindSchema) input: OrganizationKindInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizationsService.setKind(input, user);
  }

  /**
   * What the caller's own organization already has.
   * GET /api/organizations/setup
   * Route policy accepts ADMIN_ROLES.
   */
  @Get('setup')
  @Roles(...ADMIN_ROLES)
  setup(@CurrentUser() user: AuthUser) {
    return this.organizationsService.setup(user);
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
