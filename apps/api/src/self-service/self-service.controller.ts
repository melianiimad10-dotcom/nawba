import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  selfAttendanceEventSchema,
  selfAttendanceQuerySchema,
  updateMyProfileSchema,
  type SelfAttendanceEventInput,
  type SelfAttendanceQuery,
  type UpdateMyProfileInput,
} from '@workforce/shared';
import { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SelfServiceService } from './self-service.service';

@Controller('me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'employee',
  'branch_manager',
  'hr_manager',
  'company_admin',
  'super_admin',
  'accountant',
)
export class SelfServiceController {
  constructor(
    private readonly selfService: SelfServiceService,
    private readonly attendance: AttendanceService,
  ) {}

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.selfService.getProfile(user);
  }

  @Patch('profile')
  updateProfile(
    @Body(new ZodValidationPipe(updateMyProfileSchema))
    input: UpdateMyProfileInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.selfService.updateProfile(input, user);
  }

  @Get('attendance')
  attendanceHistory(
    @Query(new ZodValidationPipe(selfAttendanceQuerySchema))
    query: SelfAttendanceQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.getMyAttendance(query, user);
  }

  @Get('attendance/today')
  today(@CurrentUser() user: AuthUser) {
    return this.attendance.getMyToday(user);
  }

  @Get('attendance/stats')
  stats(
    @Query(new ZodValidationPipe(selfAttendanceQuerySchema))
    query: SelfAttendanceQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.getMyStats(query, user);
  }

  @Post('attendance/events')
  record(
    @Body(new ZodValidationPipe(selfAttendanceEventSchema))
    input: SelfAttendanceEventInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.recordSelfEvent(input, user);
  }
}
