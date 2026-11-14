import {
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  attendanceReportQuerySchema,
  type AttendanceReportQuery,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('attendance')
  @Roles(
    'employee',
    'branch_manager',
    'hr_manager',
    'company_admin',
    'super_admin',
    'accountant',
  )
  async attendance(
    @Query(new ZodValidationPipe(attendanceReportQuerySchema))
    query: AttendanceReportQuery,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const report = await this.reportsService.attendanceReport(
      query,
      user,
    );

    if (query.format === 'csv') {
      response.setHeader(
        'Content-Type',
        'text/csv; charset=utf-8',
      );
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="attendance-report.csv"',
      );
      return this.reportsService.toCsv(report);
    }

    if (query.format === 'xls') {
      response.setHeader(
        'Content-Type',
        'application/vnd.ms-excel; charset=utf-8',
      );
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="attendance-report.xls"',
      );
      return this.reportsService.toSpreadsheetXml(report);
    }

    return report;
  }
}
