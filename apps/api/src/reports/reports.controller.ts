import { Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  attendanceReportQuerySchema,
  type AttendanceReportQuery,
} from '@nawba/shared';
import { ALL_ROLES, CurrentUser, ProtectedController, Roles, type AuthUser } from '../common/auth';
import { ValidQuery } from '../common/pipes/request-params';
import { ReportsService } from './reports.service';

@ProtectedController('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * Use the same scoped report for JSON, CSV and spreadsheet responses.
   * GET /api/reports/attendance
   * Route policy accepts ALL_ROLES.
   * @see attendanceReportQuerySchema for query parameter validation.
   */
  @Get('attendance')
  @Roles(...ALL_ROLES)
  async attendance(
    @ValidQuery(attendanceReportQuerySchema)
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
