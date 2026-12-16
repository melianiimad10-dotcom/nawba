import { Get, Patch, Post } from '@nestjs/common';
import {
  selfAttendanceEventSchema,
  selfAttendanceQuerySchema,
  updateMyProfileSchema,
  type SelfAttendanceEventInput,
  type SelfAttendanceQuery,
  type UpdateMyProfileInput,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { AttendanceService } from '../attendance/attendance.service';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { SelfServiceService } from './self-service.service';

@ProtectedController('me')
@Roles(...ALL_ROLES)
export class SelfServiceController {
  constructor(
    private readonly selfService: SelfServiceService,
    private readonly attendance: AttendanceService,
  ) {}

  /**
   * Read the profile linked to the authenticated account.
   * GET /api/me/profile
   * Route policy accepts ALL_ROLES.
   */
  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.selfService.getProfile(user);
  }

  /**
   * Limit self-service edits to fields allowed by the profile schema.
   * PATCH /api/me/profile
   * Route policy accepts ALL_ROLES.
   * @see updateMyProfileSchema for request body validation.
   */
  @Patch('profile')
  updateProfile(
    @ValidBody(updateMyProfileSchema)
    input: UpdateMyProfileInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.selfService.updateProfile(input, user);
  }

  /**
   * Select the caller’s attendance records for the requested period.
   * GET /api/me/attendance
   * Route policy accepts ALL_ROLES.
   * @see selfAttendanceQuerySchema for query parameter validation.
   */
  @Get('attendance')
  attendanceHistory(
    @ValidQuery(selfAttendanceQuerySchema)
    query: SelfAttendanceQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.getMyAttendance(query, user);
  }

  /**
   * Load the current workday for the signed-in employee.
   * GET /api/me/attendance/today
   * Route policy accepts ALL_ROLES.
   */
  @Get('attendance/today')
  today(@CurrentUser() user: AuthUser) {
    return this.attendance.getMyToday(user);
  }

  /**
   * Compute the current employee’s attendance summary.
   * GET /api/me/attendance/stats
   * Route policy accepts ALL_ROLES.
   * @see selfAttendanceQuerySchema for query parameter validation.
   */
  @Get('attendance/stats')
  stats(
    @ValidQuery(selfAttendanceQuerySchema)
    query: SelfAttendanceQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.getMyStats(query, user);
  }

  /**
   * Record a personal event using the session as the identity source.
   * POST /api/me/attendance/events
   * Route policy accepts ALL_ROLES.
   * @see selfAttendanceEventSchema for request body validation.
   */
  @Post('attendance/events')
  record(
    @ValidBody(selfAttendanceEventSchema)
    input: SelfAttendanceEventInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.recordSelfEvent(input, user);
  }
}
