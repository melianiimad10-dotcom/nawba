import { Get, Post } from '@nestjs/common';
import {
  attendanceDashboardQuerySchema,
  attendanceEventsQuerySchema,
  createAttendanceEventSchema,
  recalculateAttendanceSchema,
  type AttendanceDashboardQuery,
  type AttendanceEventsQuery,
  type CreateAttendanceEventInput,
  type RecalculateAttendanceInput,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, MANAGER_ROLES, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { AttendanceService } from './attendance.service';

@ProtectedController('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  /**
   * Submit a managed attendance event for an employee.
   * POST /api/attendance/events
   * Route policy accepts MANAGER_ROLES.
   * @see createAttendanceEventSchema for request body validation.
   */
  @Post('events')
  @Roles(...MANAGER_ROLES)
  createEvent(
    @ValidBody(createAttendanceEventSchema)
    input: CreateAttendanceEventInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.createEvent(input, user);
  }

  /**
   * Filter the event stream within the effective access scope.
   * GET /api/attendance/events
   * Route policy accepts ALL_ROLES.
   * @see attendanceEventsQuerySchema for query parameter validation.
   */
  @Get('events')
  @Roles(...ALL_ROLES)
  listEvents(
    @ValidQuery(attendanceEventsQuerySchema)
    query: AttendanceEventsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.listEvents(query, user);
  }

  /**
   * Build the dashboard from the requested attendance period.
   * GET /api/attendance/dashboard
   * Route policy accepts ALL_ROLES.
   * @see attendanceDashboardQuerySchema for query parameter validation.
   */
  @Get('dashboard')
  @Roles(...ALL_ROLES)
  dashboard(
    @ValidQuery(attendanceDashboardQuerySchema)
    query: AttendanceDashboardQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.getDashboard(query, user);
  }

  /**
   * Rebuild derived attendance records from recorded events.
   * POST /api/attendance/recalculate
   * Route policy accepts MANAGER_ROLES.
   * @see recalculateAttendanceSchema for request body validation.
   */
  @Post('recalculate')
  @Roles(...MANAGER_ROLES)
  recalculate(
    @ValidBody(recalculateAttendanceSchema)
    input: RecalculateAttendanceInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.recalculate(input, user);
  }
}
