import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AttendanceDashboard,
  AttendanceDashboardQuery,
  AttendanceEventsQuery,
  AttendanceRow,
} from '@nawba/shared';
import {
  assertBranchAccess,
  canAccessAllBranches,
  isEmployeeOnly,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { liveStatus, loadAttendancePeriod } from './attendance-period';
import {
  findAttendanceEmployee,
  organizationTimeZone,
} from './attendance.records';
import { dateRangeInTimeZone } from './attendance.time';

/** Builds a scoped Prisma where-clause for listing attendance events. */
export async function buildAttendanceEventWhere(
  prisma: PrismaService,
  query: AttendanceEventsQuery,
  user: AuthUser,
): Promise<Prisma.AttendanceEventWhereInput> {
  const where: Prisma.AttendanceEventWhereInput = {
    organizationId: user.organizationId,
  };

  if (isEmployeeOnly(user)) {
    if (!user.employeeId) {
      throw new ForbiddenException(
        'Employee account is not linked to an employee record',
      );
    }
    if (query.employeeId && query.employeeId !== user.employeeId) {
      throw new ForbiddenException('Employee access denied');
    }
    where.employeeId = user.employeeId;
  } else if (query.employeeId) {
    const employee = await findAttendanceEmployee(prisma, query.employeeId);
    assertBranchAccess(user, employee.organizationId, employee.branchId);
    where.employeeId = employee.id;
  } else if (!canAccessAllBranches(user)) {
    if (!user.branchId) {
      throw new ForbiddenException('Branch scope required');
    }
    where.branchId = user.branchId;
  }

  const fromDate = query.from ?? query.to;
  const toDate = query.to ?? query.from;
  if (fromDate && toDate) {
    const timezone = await organizationTimeZone(prisma, user.organizationId);
    where.occurredAt = {
      gte: dateRangeInTimeZone(fromDate, timezone).start,
      lte: dateRangeInTimeZone(toDate, timezone).end,
    };
  }

  return where;
}

/** Resolves the employee or branch scope allowed for the attendance dashboard. */
export async function resolveDashboardScope(
  prisma: PrismaService,
  query: AttendanceDashboardQuery,
  user: AuthUser,
): Promise<{ selfEmployeeId?: string; branchId?: string }> {
  if (isEmployeeOnly(user)) {
    if (!user.employeeId) {
      throw new ForbiddenException(
        'Employee account is not linked to an employee record',
      );
    }
    if (query.branchId) {
      throw new ForbiddenException(
        'Branch filtering is not available for employees',
      );
    }
    return { selfEmployeeId: user.employeeId };
  }

  if (query.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: query.branchId },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    assertBranchAccess(user, branch.organizationId, branch.id);
    return { branchId: query.branchId };
  }

  if (!canAccessAllBranches(user)) {
    if (!user.branchId) {
      throw new ForbiddenException('Branch scope required');
    }
    return { branchId: user.branchId };
  }

  return {};
}

/** Computes the attendance dashboard payload for the given date and scope. */
export async function buildAttendanceDashboard(
  prisma: PrismaService,
  organizationId: string,
  date: string,
  timezone: string,
  scope: { selfEmployeeId?: string; branchId?: string },
): Promise<AttendanceDashboard> {
  const employees = await prisma.employee.findMany({
    where: scope.selfEmployeeId
      ? { id: scope.selfEmployeeId }
      : {
          organizationId,
          ...(scope.branchId ? { branchId: scope.branchId } : {}),
        },
    include: { branch: { select: { id: true, name: true } } },
    orderBy: { fullName: 'asc' },
  });

  if (employees.length === 0) {
    return emptyDashboard(date);
  }

  const period = await loadAttendancePeriod(
    prisma,
    organizationId,
    employees.map((e) => e.id),
    date,
    date,
    timezone,
    scope.branchId,
  );
  const forEmployee = period(date);
  const now = new Date();
  const rows: AttendanceRow[] = employees.map((employee) => {
    const calc = forEmployee(employee.id);
    return {
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeNumber: employee.employeeNumber,
      branchId: employee.branch.id,
      branchName: employee.branch.name,
      checkInAt: calc.checkInAt?.toISOString() ?? null,
      checkOutAt: calc.checkOutAt?.toISOString() ?? null,
      breakMinutes: calc.breakMinutes,
      workedMinutes: calc.workedMinutes,
      lateMinutes: calc.lateMinutes,
      earlyLeaveMinutes: calc.earlyLeaveMinutes,
      status: calc.shift ? liveStatus(calc.status, calc.shift, now) : calc.status,
    };
  });

  return summarizeDashboardRows(date, rows);
}

function summarizeDashboardRows(
  date: string,
  rows: AttendanceRow[],
): AttendanceDashboard {
  return {
    date,
    totalEmployees: rows.length,
    present: rows.filter((row) => row.checkInAt !== null).length,
    late: rows.filter((row) => row.lateMinutes > 0).length,
    absent: rows.filter((row) => row.status === 'absent').length,
    missingCheckout: rows.filter((row) => row.status === 'missing_checkout')
      .length,
    off: rows.filter((row) => row.status === 'off').length,
    totalWorkedMinutes: rows.reduce((sum, row) => sum + row.workedMinutes, 0),
    rows,
  };
}

/** Returns a zeroed attendance dashboard when no employees match the scope. */
export function emptyDashboard(date: string): AttendanceDashboard {
  return {
    date,
    totalEmployees: 0,
    present: 0,
    late: 0,
    absent: 0,
    missingCheckout: 0,
    off: 0,
    totalWorkedMinutes: 0,
    rows: [],
  };
}
