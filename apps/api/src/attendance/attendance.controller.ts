import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  attendanceDashboardQuerySchema,
  attendanceEventsQuerySchema,
  createAttendanceEventSchema,
  recalculateAttendanceSchema,
  type AttendanceDashboardQuery,
  type AttendanceEventsQuery,
  type CreateAttendanceEventInput,
  type RecalculateAttendanceInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AttendanceService } from './attendance.service';

@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('events')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager')
  createEvent(
    @Body(new ZodValidationPipe(createAttendanceEventSchema))
    input: CreateAttendanceEventInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.createEvent(input, user);
  }

  @Get('events')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant', 'employee')
  listEvents(
    @Query(new ZodValidationPipe(attendanceEventsQuerySchema))
    query: AttendanceEventsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.listEvents(query, user);
  }

  @Get('dashboard')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager', 'accountant', 'employee')
  dashboard(
    @Query(new ZodValidationPipe(attendanceDashboardQuerySchema))
    query: AttendanceDashboardQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.getDashboard(query, user);
  }

  @Post('recalculate')
  @Roles('super_admin', 'company_admin', 'branch_manager', 'hr_manager')
  recalculate(
    @Body(new ZodValidationPipe(recalculateAttendanceSchema))
    input: RecalculateAttendanceInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.recalculate(input, user);
  }
}
