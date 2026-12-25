import { Injectable, NotFoundException } from '@nestjs/common';
import {
  resolvePayrollRules,
  type PayrollRevisionView,
  type PayrollRulesStatus,
} from '@nawba/shared';
import type { Prisma } from '@prisma/client';
import { AttendanceService } from '../attendance/attendance.service';
import { addDays } from '../attendance/attendance.time';
import type { AuthUser } from '../common/auth';
import { FileViewRecorder } from '../file-views/file-view-recorder.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  employeeDays,
  isoDay,
  monthRange,
  payableIn,
  PAYROLL_MANAGERS,
  readSnapshot,
} from './payroll.common';
import { payrollChanges } from './payroll-history';

const ISSUED = { in: ['approved', 'paid'] };
const SLIP_FIELDS = {
  id: true,
  employeeId: true,
  month: true,
  revision: true,
  status: true,
  reference: true,
  snapshot: true,
} satisfies Prisma.PayrollSlipSelect;

function rulesStatus(month: string): PayrollRulesStatus {
  const { rules, confirmed } = resolvePayrollRules(month);
  return { id: rules.id, reviewedThrough: rules.reviewedThrough, confirmed };
}

/** Everything payroll reads. Each query is limited to one organization. */
@Injectable()
export class PayrollQueryService {
  constructor(
    private readonly db: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly fileViews: FileViewRecorder,
  ) {}

  /** Approved and paid payslips of one employee, newest first. */
  issuedSlips(organizationId: string, employeeId: string) {
    return this.db.payrollSlip.findMany({
      where: { organizationId, employeeId, status: ISSUED },
      orderBy: { month: 'desc' },
      select: {
        id: true,
        month: true,
        status: true,
        reference: true,
        paidAt: true,
        snapshot: true,
      },
    });
  }

  /** Employee identity with the payslips issued to them. */
  async employeeSlips(user: AuthUser, id: string) {
    const { organizationId } = user;
    const employee = await this.db.employee.findFirst({
      where: { id, organizationId },
      select: { fullName: true, employeeNumber: true },
    });
    if (!employee) throw new NotFoundException();
    await this.recordOpening(id, user);
    return { employee, slips: await this.issuedSlips(organizationId, id) };
  }

  /** Month view: every slip for managers, only one's own issued slip otherwise. */
  async month(month: string, user: AuthUser) {
    const { organizationId, employeeId } = user;
    const rules = rulesStatus(month);
    const manager = PAYROLL_MANAGERS.some((role) => user.roles.includes(role));
    if (!manager && !employeeId)
      return { employees: [], slips: [], previous: [], rules };
    const slips = await this.db.payrollSlip.findMany({
      where: {
        organizationId,
        month,
        ...(manager ? {} : { employeeId, status: ISSUED }),
      },
      orderBy: { employee: { fullName: 'asc' } },
      select: SLIP_FIELDS,
    });
    if (!manager) return { employees: [], slips, previous: [], rules };
    const [previous, employees] = await Promise.all([
      this.previousSlips(organizationId, month),
      this.payableEmployees(organizationId, month),
    ]);
    return { employees, slips, previous, rules };
  }

  /** Every stored version of a payslip with its author and its changes. */
  async revisions(
    user: AuthUser,
    slipId: string,
  ): Promise<PayrollRevisionView[]> {
    const { organizationId } = user;
    const rows = await this.db.payrollRevision.findMany({
      where: { slipId, organizationId, slip: { organizationId } },
      orderBy: { revision: 'asc' },
      include: { slip: { select: { employeeId: true } } },
    });
    if (!rows.length) throw new NotFoundException();
    await this.recordOpening(rows[0].slip.employeeId, user);
    const actorIds = rows.flatMap((row) => row.actorUserId ?? []);
    const actors = await this.db.user.findMany({
      where: { id: { in: actorIds }, organizationId },
      select: { id: true, fullName: true },
    });
    const names = new Map(actors.map((actor) => [actor.id, actor.fullName]));
    const versions = rows.map((row) => ({
      ...row,
      snapshot: readSnapshot(row.snapshot),
    }));
    return versions.map((row, index) => ({
      revision: row.revision,
      status: row.status as PayrollRevisionView['status'],
      createdAt: row.createdAt.toISOString(),
      actorName: names.get(row.actorUserId ?? '') ?? null,
      net: row.snapshot.net,
      changes: payrollChanges(versions[index - 1], row),
    }));
  }

  private recordOpening(employeeId: string, user: AuthUser) {
    const { organizationId } = user;
    return this.fileViews.record(
      { organizationId, employeeId, section: 'payroll' },
      user,
    );
  }

  private previousSlips(organizationId: string, month: string) {
    const lastDay = addDays(isoDay(monthRange(month).gte), -1);
    return this.db.payrollSlip.findMany({
      where: { organizationId, month: lastDay.slice(0, 7), status: ISSUED },
      select: { employeeId: true, snapshot: true },
    });
  }

  private async payableEmployees(organizationId: string, month: string) {
    const date = monthRange(month);
    const employees = await this.db.employee.findMany({
      where: payableIn(organizationId, month),
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
        employmentType: true,
        startDate: true,
        overtimeRequests: {
          where: { status: 'approved', date },
          select: { minutes: true },
        },
        leaveRequests: {
          where: {
            status: 'approved',
            startDate: { lt: date.lt },
            endDate: { gte: date.gte },
          },
          select: {
            startDate: true,
            endDate: true,
            leaveType: { select: { name: true } },
          },
        },
      },
    });
    const issues = await this.attendanceIssues(organizationId, month, employees);
    return employees.map((employee) => {
      const attendanceIssues = issues.get(employee.id) ?? 0;
      return {
        ...employee,
        startDate: isoDay(employee.startDate),
        ...employeeDays(month, employee.startDate),
        attendanceIssues,
        _count: { attendanceSessions: attendanceIssues },
      };
    });
  }

  /** Counts anomalies from the hiring day on, never before it. */
  private async attendanceIssues(
    organizationId: string,
    month: string,
    employees: { id: string; startDate: Date }[],
  ) {
    const first = `${month}-01`;
    const last = addDays(isoDay(monthRange(month).lt), -1);
    const groups = new Map<string, string[]>();
    for (const { id, startDate } of employees) {
      const hired = isoDay(startDate);
      const from = hired > first ? hired : first;
      groups.set(from, [...(groups.get(from) ?? []), id]);
    }
    const counts = await Promise.all(
      [...groups].map(([from, ids]) =>
        this.attendance.countPayrollIssues(organizationId, ids, from, last),
      ),
    );
    return new Map(counts.flatMap((group) => [...group]));
  }
}
