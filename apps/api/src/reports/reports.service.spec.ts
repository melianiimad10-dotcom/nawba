import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type {
  AttendanceReport,
  AttendanceReportRow,
} from '@workforce/shared';
import type { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { ReportsService } from './reports.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const employeeRecord = {
  id: 'emp-1',
  fullName: 'Employee One',
  employeeNumber: 'E-001',
  branch: { name: 'Main' },
};

const presentRow: AttendanceReportRow = {
  employeeId: 'emp-1',
  employeeName: 'Employee One',
  employeeNumber: 'E-001',
  branchName: 'Main',
  date: '2026-11-08',
  status: 'present',
  checkInAt: '2026-11-08T08:00:00.000Z',
  checkOutAt: '2026-11-08T17:00:00.000Z',
  workedMinutes: 480,
  lateMinutes: 0,
  earlyLeaveMinutes: 0,
};

const employeeUser: AuthUser = {
  userId: 'user-employee',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  roles: ['employee'],
};

const branchManager: AuthUser = {
  userId: 'user-manager',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  roles: ['branch_manager'],
};

const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

describe('ReportsService', () => {
  const employeeFindMany = jest.fn();
  const getDashboard = jest.fn();

  const prisma = {
    employee: { findMany: employeeFindMany },
  } as unknown as PrismaService;
  const attendance = {
    getDashboard,
  } as unknown as AttendanceService;

  const service = new ReportsService(prisma, attendance);

  beforeEach(() => {
    jest.clearAllMocks();
    employeeFindMany.mockResolvedValue([employeeRecord]);
    getDashboard.mockResolvedValue({
      date: '2026-11-08',
      totalEmployees: 1,
      present: 1,
      late: 0,
      absent: 0,
      missingCheckout: 0,
      off: 0,
      totalWorkedMinutes: 480,
      rows: [presentRow],
    });
  });

  it('rejects an inverted date range before querying', async () => {
    await expect(
      service.attendanceReport(
        { from: '2026-11-10', to: '2026-11-09', format: 'json' },
        hrUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(employeeFindMany).not.toHaveBeenCalled();
  });

  it('rejects a date range longer than 92 days', async () => {
    await expect(
      service.attendanceReport(
        { from: '2026-01-01', to: '2026-05-01', format: 'json' },
        hrUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forces an employee report to their own records', async () => {
    const report = await service.attendanceReport(
      { from: '2026-11-08', to: '2026-11-08', format: 'json' },
      employeeUser,
    );

    expect(employeeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_ID, id: 'emp-1' },
      }),
    );
    expect(getDashboard).toHaveBeenCalledWith(
      { date: '2026-11-08', branchId: undefined },
      employeeUser,
    );
    expect(report.rows).toHaveLength(1);
    expect(report.totals.present).toBe(1);
  });

  it('blocks an employee from reporting on a coworker', async () => {
    await expect(
      service.attendanceReport(
        {
          from: '2026-11-08',
          to: '2026-11-08',
          employeeId: 'emp-2',
          format: 'json',
        },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      service.attendanceReport(
        { from: '2026-11-08', to: '2026-11-08', format: 'json' },
        {
          userId: 'user-manager',
          organizationId: ORG_ID,
          roles: ['branch_manager'],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks a branch manager from another branch', async () => {
    await expect(
      service.attendanceReport(
        {
          from: '2026-11-08',
          to: '2026-11-08',
          branchId: 'branch-2',
          format: 'json',
        },
        branchManager,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager report to their branch', async () => {
    await service.attendanceReport(
      { from: '2026-11-08', to: '2026-11-08', format: 'json' },
      branchManager,
    );

    expect(employeeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_ID, branchId: BRANCH_ID },
      }),
    );
    expect(getDashboard).toHaveBeenCalledWith(
      { date: '2026-11-08', branchId: BRANCH_ID },
      branchManager,
    );
  });

  it('returns an empty report when no employee matches', async () => {
    employeeFindMany.mockResolvedValue([]);

    const report = await service.attendanceReport(
      { from: '2026-11-08', to: '2026-11-08', format: 'json' },
      hrUser,
    );

    expect(report).toEqual({
      from: '2026-11-08',
      to: '2026-11-08',
      rows: [],
      totals: {
        days: 0,
        present: 0,
        late: 0,
        absent: 0,
        missingCheckout: 0,
        totalWorkedMinutes: 0,
      },
    });
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it('aggregates totals across dashboard rows', async () => {
    getDashboard.mockResolvedValue({
      date: '2026-11-08',
      totalEmployees: 4,
      present: 1,
      late: 1,
      absent: 1,
      missingCheckout: 1,
      off: 0,
      totalWorkedMinutes: 900,
      rows: [
        presentRow,
        { ...presentRow, employeeId: 'emp-2', status: 'late', lateMinutes: 15 },
        {
          ...presentRow,
          employeeId: 'emp-3',
          status: 'absent',
          checkInAt: null,
          checkOutAt: null,
          workedMinutes: 0,
        },
        {
          ...presentRow,
          employeeId: 'emp-4',
          status: 'missing_checkout',
          checkOutAt: null,
          workedMinutes: 0,
        },
      ],
    });
    employeeFindMany.mockResolvedValue([
      employeeRecord,
      { ...employeeRecord, id: 'emp-2' },
      { ...employeeRecord, id: 'emp-3' },
      { ...employeeRecord, id: 'emp-4' },
    ]);

    const report = await service.attendanceReport(
      { from: '2026-11-08', to: '2026-11-08', format: 'json' },
      hrUser,
    );

    expect(report.totals).toEqual({
      days: 4,
      present: 3,
      late: 1,
      absent: 1,
      missingCheckout: 1,
      totalWorkedMinutes: 960,
    });
  });

  it('escapes commas and quotes in CSV cells', () => {
    const report: AttendanceReport = {
      from: '2026-11-08',
      to: '2026-11-08',
      rows: [
        {
          ...presentRow,
          employeeName: 'Doe, "Jane"',
          branchName: 'Main',
        },
      ],
      totals: {
        days: 1,
        present: 1,
        late: 0,
        absent: 0,
        missingCheckout: 0,
        totalWorkedMinutes: 480,
      },
    };

    const csv = service.toCsv(report);

    expect(csv).toContain('"Doe, ""Jane"""');
  });

  it('prevents spreadsheet formulas in untrusted CSV cells', () => {
    const report: AttendanceReport = {
      from: '2026-11-08',
      to: '2026-11-08',
      rows: [
        {
          ...presentRow,
          employeeNumber: '=1+1',
          employeeName: '  @SUM(1,2)',
          branchName: '-HYPERLINK("https://example.com")',
        },
      ],
      totals: {
        days: 1,
        present: 1,
        late: 0,
        absent: 0,
        missingCheckout: 0,
        totalWorkedMinutes: 480,
      },
    };

    const csv = service.toCsv(report);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('"\'  @SUM(1,2)"');
    expect(csv).toContain('"\'-HYPERLINK(""https://example.com"")"');
  });

  it('escapes XML special characters in the spreadsheet export', () => {
    const report: AttendanceReport = {
      from: '2026-11-08',
      to: '2026-11-08',
      rows: [{ ...presentRow, employeeName: 'A & B <C>' }],
      totals: {
        days: 1,
        present: 1,
        late: 0,
        absent: 0,
        missingCheckout: 0,
        totalWorkedMinutes: 480,
      },
    };

    const xml = service.toSpreadsheetXml(report);

    expect(xml).toContain('A &amp; B &lt;C&gt;');
    expect(xml).toContain('ss:Name="Attendance"');
  });
});
