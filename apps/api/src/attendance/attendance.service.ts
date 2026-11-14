import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AttendanceDashboard,
  AttendanceDashboardQuery,
  AttendanceEventDto,
  AttendanceEventsQuery,
  AttendanceRow,
  AttendanceSource,
  AttendanceStatus,
  CreateAttendanceEventInput,
  MyAttendanceDayDto,
  MyAttendanceStatsDto,
  RecalculateAttendanceInput,
  SelfAttendanceEventInput,
  SelfAttendanceQuery,
} from '@workforce/shared';
import {
  assertBranchAccess,
  canAccessAllBranches,
  isEmployeeOnly,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import {
  attendanceEventWindow,
  calculateAttendance,
  type AttendanceCalculation,
  type AttendanceEventLike,
} from './attendance.calculator';
import {
  addDays,
  dateRangeInTimeZone,
  shiftWindow,
  todayInTimeZone,
  weekdayInTimeZone,
} from './attendance.time';

type EmployeeForAttendance = {
  id: string;
  organizationId: string;
  branchId: string;
  fullName: string;
  employeeNumber: string;
  status: string;
  branch: { id: string; name: string };
};

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async createEvent(input: CreateAttendanceEventInput, user: AuthUser) {
    const employee = await this.findEmployee(input.employeeId);
    assertBranchAccess(user, employee.organizationId, employee.branchId);

    const occurredAt = input.occurredAt
      ? new Date(input.occurredAt)
      : new Date();
    const event = await this.prisma.attendanceEvent.create({
      data: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        type: input.type,
        source: input.source,
        occurredAt,
        deviceId: input.deviceId,
        reason: input.reason,
        createdByUserId: user.userId,
      },
    });

    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    const shiftDate = await this.resolveShiftDate(
      employee.id,
      occurredAt,
      timezone,
    );
    const session = await this.recalculateForEmployeeDate(
      employee,
      shiftDate,
      timezone,
    );

    return { event: this.toEventDto(event), session };
  }

  async listEvents(
    query: AttendanceEventsQuery,
    user: AuthUser,
  ): Promise<AttendanceEventDto[]> {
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
      const employee = await this.findEmployee(query.employeeId);
      assertBranchAccess(
        user,
        employee.organizationId,
        employee.branchId,
      );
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
      const timezone = await this.organizationTimeZone(
        user.organizationId,
      );
      where.occurredAt = {
        gte: dateRangeInTimeZone(fromDate, timezone).start,
        lte: dateRangeInTimeZone(toDate, timezone).end,
      };
    }

    const events = await this.prisma.attendanceEvent.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      take: 200,
    });

    return events.map((event) => this.toEventDto(event));
  }

  async getDashboard(
    query: AttendanceDashboardQuery,
    user: AuthUser,
  ): Promise<AttendanceDashboard> {
    const timezone = await this.organizationTimeZone(
      user.organizationId,
    );
    const date = query.date ?? todayInTimeZone(timezone);
    const employeeOnly = isEmployeeOnly(user);
    let selfEmployeeId: string | undefined;
    let branchId = query.branchId;

    if (employeeOnly) {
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
      selfEmployeeId = user.employeeId;
    } else if (branchId) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: branchId },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found');
      }
      assertBranchAccess(user, branch.organizationId, branch.id);
    } else if (!canAccessAllBranches(user)) {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      branchId = user.branchId;
    }

    const employees = await this.prisma.employee.findMany({
      where: selfEmployeeId
        ? { id: selfEmployeeId }
        : {
            organizationId: user.organizationId,
            ...(branchId ? { branchId } : {}),
          },
      include: {
        branch: { select: { id: true, name: true } },
      },
      orderBy: { fullName: 'asc' },
    });

    if (employees.length === 0) {
      return emptyDashboard(date);
    }

    const employeeIds = employees.map((employee) => employee.id);
    const { start: dayStart, end: dayEnd } = dateRangeInTimeZone(
      date,
      timezone,
    );

    const assignments = await this.prisma.shiftAssignment.findMany({
      where: {
        employeeId: { in: employeeIds },
        effectiveFrom: { lte: dayEnd },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: dayStart } },
        ],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    });

    const assignmentByEmployee = new Map<
      string,
      (typeof assignments)[number]
    >();
    for (const assignment of assignments) {
      if (!assignmentByEmployee.has(assignment.employeeId)) {
        assignmentByEmployee.set(assignment.employeeId, assignment);
      }
    }

    const events = await this.prisma.attendanceEvent.findMany({
      where: {
        organizationId: user.organizationId,
        ...(selfEmployeeId
          ? { employeeId: selfEmployeeId }
          : branchId
            ? { branchId }
            : {}),
        occurredAt: {
          gte: new Date(dayStart.getTime() - 6 * 60 * 60 * 1000),
          lte: new Date(dayEnd.getTime() + 30 * 60 * 60 * 1000),
        },
      },
      orderBy: { occurredAt: 'asc' },
    });

    const eventsByEmployee = new Map<string, AttendanceEventLike[]>();
    for (const event of events) {
      const list = eventsByEmployee.get(event.employeeId) ?? [];
      list.push({
        type: event.type,
        occurredAt: event.occurredAt,
      });
      eventsByEmployee.set(event.employeeId, list);
    }

    const rows: AttendanceRow[] = employees.map((employee) => {
      const assignment = assignmentByEmployee.get(employee.id);

      if (
        !assignment ||
        !assignment.shift.workingDays.includes(
          weekdayInTimeZone(date, timezone),
        )
      ) {
        return this.emptyRow(employee, 'off');
      }

      const window = shiftWindow(
        date,
        assignment.shift.startMinute,
        assignment.shift.endMinute,
        timezone,
      );
      const calculation = calculateAttendance(
        {
          start: window.start,
          end: window.end,
          graceMinutes: assignment.shift.graceMinutes,
        },
        eventsByEmployee.get(employee.id) ?? [],
      );

      return {
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeNumber: employee.employeeNumber,
        branchId: employee.branch.id,
        branchName: employee.branch.name,
        checkInAt: calculation.checkInAt?.toISOString() ?? null,
        checkOutAt: calculation.checkOutAt?.toISOString() ?? null,
        breakMinutes: calculation.breakMinutes,
        workedMinutes: calculation.workedMinutes,
        lateMinutes: calculation.lateMinutes,
        earlyLeaveMinutes: calculation.earlyLeaveMinutes,
        status: calculation.status,
      };
    });

    return {
      date,
      totalEmployees: rows.length,
      present: rows.filter((row) => row.checkInAt !== null).length,
      late: rows.filter((row) => row.lateMinutes > 0).length,
      absent: rows.filter((row) => row.status === 'absent').length,
      missingCheckout: rows.filter(
        (row) => row.status === 'missing_checkout',
      ).length,
      off: rows.filter((row) => row.status === 'off').length,
      totalWorkedMinutes: rows.reduce(
        (total, row) => total + row.workedMinutes,
        0,
      ),
      rows,
    };
  }

  async recalculate(
    input: RecalculateAttendanceInput,
    user: AuthUser,
  ) {
    const employee = await this.findEmployee(input.employeeId);
    assertBranchAccess(user, employee.organizationId, employee.branchId);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    return this.recalculateForEmployeeDate(
      employee,
      input.date,
      timezone,
    );
  }

  /**
   * Recalculates a derived session after a server-verified event (for
   * example a branch QR scan). Authorization is enforced by the caller
   * before this method is invoked.
   */
  async recalculateVerifiedEmployee(
    employeeId: string,
    date: string,
  ) {
    const employee = await this.findEmployee(employeeId);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    return this.recalculateForEmployeeDate(
      employee,
      date,
      timezone,
    );
  }

  /**
   * Resolves the shift date and event window that attendance calculation
   * uses for an event at `at`. Returns null when no assigned shift covers
   * the time (no assignment, non-working day, or outside the margins).
   */
  async resolveShiftWindow(
    employeeId: string,
    at: Date,
  ): Promise<{ date: string; start: Date; end: Date } | null> {
    const employee = await this.findEmployee(employeeId);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    return this.resolveShiftWindowInTimeZone(
      employeeId,
      at,
      timezone,
    );
  }

  private async resolveShiftWindowInTimeZone(
    employeeId: string,
    at: Date,
    timezone: string,
  ): Promise<{ date: string; start: Date; end: Date } | null> {
    const localDate = todayInTimeZone(timezone, at);

    for (const date of [localDate, addDays(localDate, -1)]) {
      const assignment = await this.findAssignment(
        employeeId,
        date,
        timezone,
      );
      if (!assignment) {
        continue;
      }

      if (
        !assignment.shift.workingDays.includes(
          weekdayInTimeZone(date, timezone),
        )
      ) {
        continue;
      }

      const window = attendanceEventWindow(
        shiftWindow(
          date,
          assignment.shift.startMinute,
          assignment.shift.endMinute,
          timezone,
        ),
      );

      if (
        at.getTime() >= window.start.getTime() &&
        at.getTime() <= window.end.getTime()
      ) {
        return { date, start: window.start, end: window.end };
      }
    }

    return null;
  }

  async recordSelfEvent(
    input: SelfAttendanceEventInput,
    user: AuthUser,
  ) {
    const employee = await this.requireSelfEmployee(user);
    const occurredAt = input.occurredAt
      ? new Date(input.occurredAt)
      : new Date();
    const now = Date.now();

    if (occurredAt.getTime() > now + 5 * 60_000) {
      throw new BadRequestException(
        'Attendance time cannot be in the future',
      );
    }

    if (occurredAt.getTime() < now - 12 * 60 * 60_000) {
      throw new BadRequestException(
        'Attendance time is too far in the past',
      );
    }

    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    const shiftDate = await this.resolveShiftDate(
      employee.id,
      occurredAt,
      timezone,
    );
    const assignment = await this.findAssignment(
      employee.id,
      shiftDate,
      timezone,
    );
    const window = assignment
      ? shiftWindow(
          shiftDate,
          assignment.shift.startMinute,
          assignment.shift.endMinute,
          timezone,
        )
      : dateRangeInTimeZone(shiftDate, timezone);

    const events = await this.prisma.attendanceEvent.findMany({
      where: {
        employeeId: employee.id,
        occurredAt: {
          gte: new Date(window.start.getTime() - 120 * 60_000),
          lte: new Date(window.end.getTime() + 240 * 60_000),
        },
      },
      orderBy: { occurredAt: 'asc' },
    });

    this.assertSelfEventSequence(input.type, events, occurredAt);

    try {
      const event = await this.prisma.attendanceEvent.create({
        data: {
          organizationId: employee.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          type: input.type,
          source: 'web',
          occurredAt,
          deviceId: input.deviceId,
          createdByUserId: user.userId,
        },
      });

      const session = await this.recalculateForEmployeeDate(
        employee,
        shiftDate,
        timezone,
      );

      return {
        event: this.toEventDto(event),
        session,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'A duplicate attendance event already exists',
        );
      }
      throw error;
    }
  }

  async getMyAttendance(
    query: SelfAttendanceQuery,
    user: AuthUser,
  ): Promise<MyAttendanceDayDto[]> {
    const employee = await this.requireSelfEmployee(user);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    const today = todayInTimeZone(timezone);
    const from = query.from ?? addDays(today, -13);
    const to = query.to ?? today;

    if (from > to) {
      throw new BadRequestException('Invalid date range');
    }

    const days =
      Math.round(
        (new Date(`${to}T00:00:00.000Z`).getTime() -
          new Date(`${from}T00:00:00.000Z`).getTime()) /
          86_400_000,
      ) + 1;

    if (days > 31) {
      throw new BadRequestException('Date range is too large');
    }

    const result: MyAttendanceDayDto[] = [];
    let current = from;

    while (current <= to) {
      result.push(
        await this.getMyDay(employee, current, timezone),
      );
      current = addDays(current, 1);
    }

    return result;
  }

  async getMyToday(user: AuthUser): Promise<MyAttendanceDayDto> {
    const employee = await this.requireSelfEmployee(user);
    const timezone = await this.organizationTimeZone(
      employee.organizationId,
    );
    return this.getMyDay(
      employee,
      todayInTimeZone(timezone),
      timezone,
    );
  }

  async getMyStats(
    query: SelfAttendanceQuery,
    user: AuthUser,
  ): Promise<MyAttendanceStatsDto> {
    const days = await this.getMyAttendance(query, user);

    return {
      from: days[0]?.date ?? query.from ?? '',
      to: days[days.length - 1]?.date ?? query.to ?? '',
      days: days.length,
      presentDays: days.filter(
        (day) => day.status === 'present' || day.status === 'late',
      ).length,
      lateDays: days.filter((day) => day.status === 'late').length,
      absentDays: days.filter((day) => day.status === 'absent')
        .length,
      missingCheckoutDays: days.filter(
        (day) => day.status === 'missing_checkout',
      ).length,
      totalWorkedMinutes: days.reduce(
        (total, day) => total + day.workedMinutes,
        0,
      ),
      totalLateMinutes: days.reduce(
        (total, day) => total + day.lateMinutes,
        0,
      ),
      totalEarlyLeaveMinutes: days.reduce(
        (total, day) => total + day.earlyLeaveMinutes,
        0,
      ),
    };
  }

  private async getMyDay(
    employee: EmployeeForAttendance,
    date: string,
    timezone: string,
  ): Promise<MyAttendanceDayDto> {
    const assignment = await this.findAssignment(
      employee.id,
      date,
      timezone,
    );

    if (
      !assignment ||
      !assignment.shift.workingDays.includes(
        weekdayInTimeZone(date, timezone),
      )
    ) {
      const range = dateRangeInTimeZone(date, timezone);
      const events = await this.prisma.attendanceEvent.findMany({
        where: {
          employeeId: employee.id,
          occurredAt: { gte: range.start, lte: range.end },
        },
        orderBy: { occurredAt: 'asc' },
      });

      return {
        date,
        status: 'off',
        checkInAt: null,
        checkOutAt: null,
        breakMinutes: 0,
        workedMinutes: 0,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        events: events.map((event) => this.toEventDto(event)),
      };
    }

    const window = shiftWindow(
      date,
      assignment.shift.startMinute,
      assignment.shift.endMinute,
      timezone,
    );
    const events = await this.prisma.attendanceEvent.findMany({
      where: {
        employeeId: employee.id,
        occurredAt: {
          gte: new Date(window.start.getTime() - 120 * 60_000),
          lte: new Date(window.end.getTime() + 240 * 60_000),
        },
      },
      orderBy: { occurredAt: 'asc' },
    });
    const calculation = calculateAttendance(
      {
        start: window.start,
        end: window.end,
        graceMinutes: assignment.shift.graceMinutes,
      },
      events.map((event) => ({
        type: event.type,
        occurredAt: event.occurredAt,
      })),
    );

    return {
      date,
      status: calculation.status,
      checkInAt: calculation.checkInAt?.toISOString() ?? null,
      checkOutAt: calculation.checkOutAt?.toISOString() ?? null,
      breakMinutes: calculation.breakMinutes,
      workedMinutes: calculation.workedMinutes,
      lateMinutes: calculation.lateMinutes,
      earlyLeaveMinutes: calculation.earlyLeaveMinutes,
      events: events.map((event) => this.toEventDto(event)),
    };
  }

  private assertSelfEventSequence(
    type: AttendanceEventDto['type'],
    events: Array<{ type: string; occurredAt: Date }>,
    occurredAt: Date,
  ): void {
    const state = {
      checkedIn: false,
      onBreak: false,
      onExit: false,
    };

    for (const event of events) {
      if (event.occurredAt.getTime() > occurredAt.getTime()) {
        break;
      }
      if (event.type === 'check_in') state.checkedIn = true;
      else if (event.type === 'check_out') state.checkedIn = false;
      else if (event.type === 'break_start') state.onBreak = true;
      else if (event.type === 'break_end') state.onBreak = false;
      else if (event.type === 'temporary_exit') state.onExit = true;
      else if (event.type === 'return') state.onExit = false;
    }

    switch (type) {
      case 'check_in':
        if (state.checkedIn) {
          throw new BadRequestException(
            'You are already checked in',
          );
        }
        break;
      case 'check_out':
        if (!state.checkedIn) {
          throw new BadRequestException(
            'Check in before checking out',
          );
        }
        break;
      case 'break_start':
        if (!state.checkedIn || state.onBreak) {
          throw new BadRequestException(
            'Cannot start a break now',
          );
        }
        break;
      case 'break_end':
        if (!state.onBreak) {
          throw new BadRequestException('No open break');
        }
        break;
      case 'temporary_exit':
        if (!state.checkedIn || state.onExit) {
          throw new BadRequestException(
            'Cannot start a temporary exit now',
          );
        }
        break;
      case 'return':
        if (!state.onExit) {
          throw new BadRequestException(
            'No open temporary exit',
          );
        }
        break;
    }
  }

  private async requireSelfEmployee(
    user: AuthUser,
  ): Promise<EmployeeForAttendance> {
    if (!user.employeeId) {
      throw new ForbiddenException(
        'Employee account is not linked',
      );
    }

    const employee = await this.findEmployee(user.employeeId);

    if (employee.organizationId !== user.organizationId) {
      throw new ForbiddenException('Employee access denied');
    }

    if (employee.status !== 'active') {
      throw new ForbiddenException(
        'Employee account is not active',
      );
    }

    return employee;
  }

  private async recalculateForEmployeeDate(
    employee: EmployeeForAttendance,
    date: string,
    timezone: string,
  ) {
    const assignment = await this.findAssignment(
      employee.id,
      date,
      timezone,
    );

    if (
      !assignment ||
      !assignment.shift.workingDays.includes(
        weekdayInTimeZone(date, timezone),
      )
    ) {
      return this.upsertSession(employee, date, {
        status: 'off',
        checkInAt: null,
        checkOutAt: null,
        breakMinutes: 0,
        temporaryExitMinutes: 0,
        workedMinutes: 0,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
      });
    }

    const window = shiftWindow(
      date,
      assignment.shift.startMinute,
      assignment.shift.endMinute,
      timezone,
    );
    const events = await this.prisma.attendanceEvent.findMany({
      where: {
        employeeId: employee.id,
        occurredAt: {
          gte: new Date(window.start.getTime() - 120 * 60 * 1000),
          lte: new Date(window.end.getTime() + 240 * 60 * 1000),
        },
      },
      orderBy: { occurredAt: 'asc' },
    });

    const calculation = calculateAttendance(
      {
        start: window.start,
        end: window.end,
        graceMinutes: assignment.shift.graceMinutes,
      },
      events.map((event) => ({
        type: event.type,
        occurredAt: event.occurredAt,
      })),
    );

    return this.upsertSession(employee, date, calculation);
  }

  private async upsertSession(
    employee: EmployeeForAttendance,
    date: string,
    calculation: AttendanceCalculation,
  ) {
    const sessionDate = new Date(`${date}T00:00:00.000Z`);

    return this.prisma.attendanceSession.upsert({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date: sessionDate,
        },
      },
      update: {
        checkInAt: calculation.checkInAt,
        checkOutAt: calculation.checkOutAt,
        breakMinutes: calculation.breakMinutes,
        workedMinutes: calculation.workedMinutes,
        lateMinutes: calculation.lateMinutes,
        earlyLeaveMinutes: calculation.earlyLeaveMinutes,
        status: calculation.status,
        calculatedAt: new Date(),
      },
      create: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        date: sessionDate,
        checkInAt: calculation.checkInAt,
        checkOutAt: calculation.checkOutAt,
        breakMinutes: calculation.breakMinutes,
        workedMinutes: calculation.workedMinutes,
        lateMinutes: calculation.lateMinutes,
        earlyLeaveMinutes: calculation.earlyLeaveMinutes,
        status: calculation.status,
      },
    });
  }

  private async resolveShiftDate(
    employeeId: string,
    occurredAt: Date,
    timezone: string,
  ): Promise<string> {
    const localDate = todayInTimeZone(timezone, occurredAt);

    for (const date of [localDate, addDays(localDate, -1)]) {
      const assignment = await this.findAssignment(
        employeeId,
        date,
        timezone,
      );
      if (!assignment) {
        continue;
      }

      const window = shiftWindow(
        date,
        assignment.shift.startMinute,
        assignment.shift.endMinute,
        timezone,
      );
      if (
        occurredAt.getTime() >=
          window.start.getTime() - 120 * 60 * 1000 &&
        occurredAt.getTime() <=
          window.end.getTime() + 240 * 60 * 1000
      ) {
        return date;
      }
    }

    return localDate;
  }

  private async findAssignment(
    employeeId: string,
    date: string,
    timezone: string,
  ) {
    const { start, end } = dateRangeInTimeZone(date, timezone);
    return this.prisma.shiftAssignment.findFirst({
      where: {
        employeeId,
        effectiveFrom: { lte: end },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: start } },
        ],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  private async findEmployee(
    id: string,
  ): Promise<EmployeeForAttendance> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: { branch: { select: { id: true, name: true } } },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }
    return employee;
  }

  private async organizationTimeZone(
    organizationId: string,
  ): Promise<string> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return organization?.timezone ?? 'Africa/Algiers';
  }

  private emptyRow(
    employee: EmployeeForAttendance,
    status: AttendanceStatus,
  ): AttendanceRow {
    return {
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeNumber: employee.employeeNumber,
      branchId: employee.branch.id,
      branchName: employee.branch.name,
      checkInAt: null,
      checkOutAt: null,
      breakMinutes: 0,
      workedMinutes: 0,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      status,
    };
  }

  private toEventDto(event: {
    id: string;
    employeeId: string;
    type: string;
    source: string;
    occurredAt: Date;
    deviceId: string | null;
    reason: string | null;
  }): AttendanceEventDto {
    return {
      id: event.id,
      employeeId: event.employeeId,
      type: event.type as AttendanceEventDto['type'],
      source: event.source as AttendanceSource,
      occurredAt: event.occurredAt.toISOString(),
      deviceId: event.deviceId ?? undefined,
      reason: event.reason ?? undefined,
    };
  }
}

function emptyDashboard(date: string): AttendanceDashboard {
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
