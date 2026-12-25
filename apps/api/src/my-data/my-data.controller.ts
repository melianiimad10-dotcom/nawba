import { Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import { exportMyDataSchema, type ExportMyDataInput } from '@nawba/shared';
import { LoginRateLimitGuard } from '../auth/login-rate-limit.guard';
import {
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody } from '../common/pipes/request-params';
import { MyDataService } from './my-data.service';

@ProtectedController('my-data')
export class MyDataController {
  constructor(private readonly myData: MyDataService) {}

  /**
   * Copy of the caller's own data. No parameter names an employee.
   * POST /api/my-data/export
   */
  @Post('export')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  @UseGuards(LoginRateLimitGuard)
  @Header('Cache-Control', 'private, no-store')
  export(
    @ValidBody(exportMyDataSchema) input: ExportMyDataInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.myData.export(user, input);
  }
}
