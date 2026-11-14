import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserRolesSchema,
  updateUserSchema,
  type CreateUserInput,
  type ListUsersQuery,
  type UpdateUserInput,
  type UpdateUserRolesInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin', 'company_admin')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(
    @Query(new ZodValidationPipe(listUsersQuerySchema))
    query: ListUsersQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findAll(query, user);
  }

  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findOne(id, user);
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createUserSchema))
    input: CreateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.create(input, user);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateUserSchema))
    input: UpdateUserInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.update(id, input, user);
  }

  @Post(':id/activate')
  activate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setStatus(id, 'active', user);
  }

  @Post(':id/deactivate')
  deactivate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setStatus(id, 'inactive', user);
  }

  @Put(':id/roles')
  replaceRoles(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateUserRolesSchema))
    input: UpdateUserRolesInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.replaceRoles(id, input, user);
  }

  @Post(':id/password-reset')
  createPasswordReset(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.createPasswordResetToken(id, user);
  }
}
