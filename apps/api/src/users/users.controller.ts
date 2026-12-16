import { Get, Patch, Post, Put } from '@nestjs/common';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserRolesSchema,
  updateUserSchema,
  type CreateUserInput,
  type ListUsersQuery,
  type UpdateUserInput,
  type UpdateUserRolesInput,
} from '@nawba/shared';
import { ADMIN_ROLES, CurrentUser, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { UsersService } from './users.service';

@ProtectedController('users')
@Roles(...ADMIN_ROLES)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Search user accounts independently of the employee directory.
   * GET /api/users
   * Route policy accepts ADMIN_ROLES.
   * @see listUsersQuerySchema for query parameter validation.
   */
  @Get()
  findAll(
    @ValidQuery(listUsersQuerySchema)
    query: ListUsersQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findAll(query, user);
  }

  /**
   * Read a user account by its account ID.
   * GET /api/users/:id
   * Route policy accepts ADMIN_ROLES.
   */
  @Get(':id')
  findOne(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findOne(id, user);
  }

  /**
   * Provision a sign-in account under the administrator’s scope.
   * POST /api/users
   * Route policy accepts ADMIN_ROLES.
   * @see createUserSchema for request body validation.
   */
  @Post()
  create(
    @ValidBody(createUserSchema)
    input: CreateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.create(input, user);
  }

  /**
   * Update account details separately from role replacement.
   * PATCH /api/users/:id
   * Route policy accepts ADMIN_ROLES.
   * @see updateUserSchema for request body validation.
   */
  @Patch(':id')
  update(
    @UuidParam() id: string,
    @ValidBody(updateUserSchema)
    input: UpdateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.update(id, input, user);
  }

  /**
   * Allow the selected account to sign in again.
   * POST /api/users/:id/activate
   * Route policy accepts ADMIN_ROLES.
   */
  @Post(':id/activate')
  activate(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setStatus(id, 'active', user);
  }

  /**
   * Disable account access without deleting employee history.
   * POST /api/users/:id/deactivate
   * Route policy accepts ADMIN_ROLES.
   */
  @Post(':id/deactivate')
  deactivate(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setStatus(id, 'inactive', user);
  }

  /**
   * Replace the complete role set in a single operation.
   * PUT /api/users/:id/roles
   * Route policy accepts ADMIN_ROLES.
   * @see updateUserRolesSchema for request body validation.
   */
  @Put(':id/roles')
  replaceRoles(
    @UuidParam() id: string,
    @ValidBody(updateUserRolesSchema)
    input: UpdateUserRolesInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.replaceRoles(id, input, user);
  }

  /**
   * Start an administrative reset for the selected account.
   * POST /api/users/:id/password-reset
   * Route policy accepts ADMIN_ROLES.
   */
  @Post(':id/password-reset')
  createPasswordReset(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.createPasswordResetToken(id, user);
  }
}
