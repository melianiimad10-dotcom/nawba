import { HttpCode, Post } from '@nestjs/common';
import { staffingRequestSchema, type StaffingRequest } from '@nawba/shared';
import {
  CurrentUser,
  MANAGER_ROLES,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody } from '../common/pipes/request-params';
import { StaffingService } from './staffing.service';

@ProtectedController('staffing')
export class StaffingController {
  constructor(private readonly staffing: StaffingService) {}

  /** What would be missing if people were away. Writes nothing. POST /api/staffing/simulate */
  @Post('simulate')
  @HttpCode(200)
  @Roles(...MANAGER_ROLES)
  simulate(
    @ValidBody(staffingRequestSchema) input: StaffingRequest,
    @CurrentUser() user: AuthUser,
  ) {
    return this.staffing.simulate(input, user);
  }
}
