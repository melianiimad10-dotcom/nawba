import { Get, Header } from '@nestjs/common';
import { fileViewsQuerySchema, type FileViewsQuery } from '@nawba/shared';
import {
  ADMIN_ROLES,
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { UuidParam, ValidQuery } from '../common/pipes/request-params';
import { FileViewsService } from './file-views.service';

@ProtectedController('file-views')
export class FileViewsController {
  constructor(private readonly views: FileViewsService) {}

  /** Who opened the caller's own file, by role. GET /api/file-views/mine */
  @Get('mine')
  @Roles(...ALL_ROLES)
  @Header('Cache-Control', 'private, no-store')
  mine(
    @ValidQuery(fileViewsQuerySchema) query: FileViewsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.views.mine(user, query.page);
  }

  /** Who opened an employee's file, by name. GET /api/file-views/employees/:id */
  @Get('employees/:id')
  @Roles(...ADMIN_ROLES)
  @Header('Cache-Control', 'private, no-store')
  ofEmployee(
    @UuidParam() id: string,
    @ValidQuery(fileViewsQuerySchema) query: FileViewsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.views.ofEmployee(id, user, query.page);
  }
}
