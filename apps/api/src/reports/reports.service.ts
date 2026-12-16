import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type {
  AttendanceReport,
  AttendanceReportQuery,
  AttendanceReportRow,
} from '@nawba/shared';
import { addDays } from '../attendance/attendance.time';
import { AttendanceService } from '../attendance/attendance.service';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/** Generates attendance reports and CSV/Excel exports within the caller's scope. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
  ) {}

  /** Computes a multi-day attendance report and summary totals for authorized employees. */
  async attendanceReport(
    query: AttendanceReportQuery,
    user: AuthUser,
  ): Promise<AttendanceReport> {
    const dates = buildReportDates(query.from, query.to);
    const { branchId, employeeId } = resolveReportScope(query, user);

    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId: user.organizationId,
        ...(branchId ? { branchId } : {}),
        ...(employeeId ? { id: employeeId } : {}),
      },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
        branch: { select: { name: true } },
      },
    });
    if (employees.length === 0) {
      return emptyReport(query.from, query.to);
    }

    const allowed = new Set(employees.map((employee) => employee.id));
    const dashboards = await Promise.all(
      dates.map((date) =>
        this.attendance.getDashboard({ date, branchId }, user),
      ),
    );
    const rows: AttendanceReportRow[] = dashboards.flatMap((dashboard, index) =>
      dashboard.rows
        .filter((row) => allowed.has(row.employeeId))
        .map((row) => ({
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          employeeNumber: row.employeeNumber,
          branchName: row.branchName,
          date: dates[index],
          status: row.status,
          checkInAt: row.checkInAt,
          checkOutAt: row.checkOutAt,
          workedMinutes: row.workedMinutes,
          lateMinutes: row.lateMinutes,
          earlyLeaveMinutes: row.earlyLeaveMinutes,
        })),
    );

    return {
      from: query.from,
      to: query.to,
      rows,
      totals: summarizeReportRows(rows),
    };
  }

  /** Serializes an attendance report as a CSV string. */
  toCsv(report: AttendanceReport): string {
    return buildReportTable(report)
      .map((line) => line.map(csvEscape).join(','))
      .join('\r\n');
  }

  /** Serializes an attendance report as Excel SpreadsheetML XML. */
  toSpreadsheetXml(report: AttendanceReport): string {
    const xmlRows = buildReportTable(report)
      .map(
        (row) =>
          `<Row>${row
            .map(
              (cell) =>
                `<Cell><Data ss:Type="String">${xmlEscape(
                  String(cell),
                )}</Data></Cell>`,
            )
            .join('')}</Row>`,
      )
      .join('');

    return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Attendance"><Table>${xmlRows}</Table></Worksheet></Workbook>`;
  }
}

function buildReportTable(report: AttendanceReport): string[][] {
  const header = [
    'Date',
    'Employee Number',
    'Employee',
    'Branch',
    'Status',
    'Check-in',
    'Check-out',
    'Worked Minutes',
    'Late Minutes',
    'Early Leave Minutes',
  ];
  return [
    header,
    ...report.rows.map((row) => [
      row.date,
      row.employeeNumber,
      row.employeeName,
      row.branchName,
      row.status,
      row.checkInAt ?? '',
      row.checkOutAt ?? '',
      String(row.workedMinutes),
      String(row.lateMinutes),
      String(row.earlyLeaveMinutes),
    ]),
  ];
}

function buildReportDates(from: string, to: string): string[] {
  if (from > to) {
    throw new BadRequestException('Invalid date range');
  }
  const range =
    Math.round(
      (new Date(`${to}T00:00:00.000Z`).getTime() -
        new Date(`${from}T00:00:00.000Z`).getTime()) /
        86_400_000,
    ) + 1;
  if (range > 92) {
    throw new BadRequestException('Date range is too large');
  }
  const dates: string[] = [];
  for (let current = from; current <= to; current = addDays(current, 1)) {
    dates.push(current);
  }
  return dates;
}

function resolveReportScope(query: AttendanceReportQuery, user: AuthUser) {
  const scope = resolveAccessScope(user);
  if (scope === 'self') {
    if (!user.employeeId) {
      throw new ForbiddenException('Employee account is not linked');
    }
    if (query.employeeId && query.employeeId !== user.employeeId) {
      throw new ForbiddenException('Employee access denied');
    }
    return { employeeId: user.employeeId, branchId: undefined };
  }
  if (scope === 'branch') {
    if (!user.branchId) {
      throw new ForbiddenException('Branch scope required');
    }
    if (query.branchId && query.branchId !== user.branchId) {
      throw new ForbiddenException('Branch access denied');
    }
    return { employeeId: query.employeeId, branchId: user.branchId };
  }
  return { employeeId: query.employeeId, branchId: query.branchId };
}

function summarizeReportRows(rows: AttendanceReportRow[]) {
  return {
    days: rows.length,
    present: rows.filter((row) => row.checkInAt !== null).length,
    late: rows.filter((row) => row.lateMinutes > 0).length,
    absent: rows.filter((row) => row.status === 'absent').length,
    missingCheckout: rows.filter((row) => row.status === 'missing_checkout')
      .length,
    totalWorkedMinutes: rows.reduce((total, row) => total + row.workedMinutes, 0),
  };
}

function emptyReport(from: string, to: string): AttendanceReport {
  return {
    from,
    to,
    rows: [],
    totals: {
      days: 0,
      present: 0,
      late: 0,
      absent: 0,
      missingCheckout: 0,
      totalWorkedMinutes: 0,
    },
  };
}

function csvEscape(value: string): string {
  const safe = /^[\s\x00-\x1f]*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe)
    ? `"${safe.replace(/"/g, '""')}"`
    : safe;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
