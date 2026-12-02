import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type {
  AttendanceReport,
  AttendanceReportQuery,
  AttendanceReportRow,
} from '@workforce/shared';
import { addDays } from '../attendance/attendance.time';
import { AttendanceService } from '../attendance/attendance.service';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
  ) {}

  async attendanceReport(
    query: AttendanceReportQuery,
    user: AuthUser,
  ): Promise<AttendanceReport> {
    if (query.from > query.to) {
      throw new BadRequestException('Invalid date range');
    }

    const range =
      Math.round(
        (new Date(`${query.to}T00:00:00.000Z`).getTime() -
          new Date(`${query.from}T00:00:00.000Z`).getTime()) /
          86_400_000,
      ) + 1;

    if (range > 92) {
      throw new BadRequestException('Date range is too large');
    }

    const scope = resolveAccessScope(user);
    let branchId = query.branchId;
    let employeeId = query.employeeId;

    if (scope === 'self') {
      if (!user.employeeId) {
        throw new ForbiddenException('Employee account is not linked');
      }
      if (employeeId && employeeId !== user.employeeId) {
        throw new ForbiddenException('Employee access denied');
      }
      employeeId = user.employeeId;
      branchId = undefined;
    } else if (scope === 'branch') {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      if (branchId && branchId !== user.branchId) {
        throw new ForbiddenException('Branch access denied');
      }
      branchId = user.branchId;
    }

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
      return {
        from: query.from,
        to: query.to,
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

    const allowed = new Map(
      employees.map((employee) => [employee.id, employee]),
    );
    const rows: AttendanceReportRow[] = [];
    let current = query.from;

    while (current <= query.to) {
      const dashboard = await this.attendance.getDashboard(
        { date: current, branchId },
        user,
      );

      for (const row of dashboard.rows) {
        if (!allowed.has(row.employeeId)) {
          continue;
        }

        rows.push({
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          employeeNumber: row.employeeNumber,
          branchName: row.branchName,
          date: current,
          status: row.status,
          checkInAt: row.checkInAt,
          checkOutAt: row.checkOutAt,
          workedMinutes: row.workedMinutes,
          lateMinutes: row.lateMinutes,
          earlyLeaveMinutes: row.earlyLeaveMinutes,
        });
      }

      current = addDays(current, 1);
    }

    return {
      from: query.from,
      to: query.to,
      rows,
      totals: {
        days: rows.length,
        present: rows.filter((row) => row.checkInAt !== null).length,
        late: rows.filter((row) => row.lateMinutes > 0).length,
        absent: rows.filter((row) => row.status === 'absent').length,
        missingCheckout: rows.filter(
          (row) => row.status === 'missing_checkout',
        ).length,
        totalWorkedMinutes: rows.reduce(
          (total, row) => total + row.workedMinutes,
          0,
        ),
      },
    };
  }

  toCsv(report: AttendanceReport): string {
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
    const lines = [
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

    return lines
      .map((line) => line.map(csvEscape).join(','))
      .join('\r\n');
  }

  toSpreadsheetXml(report: AttendanceReport): string {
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
    const rows = [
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

    const xmlRows = rows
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

function csvEscape(value: string): string {
  // Quoted CSV fields can still be evaluated as formulas by spreadsheet apps.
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
