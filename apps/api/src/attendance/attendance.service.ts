import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AttendanceDashboard,
  AttendanceDashboardQuery,
  AttendanceEventDto,
  AttendanceEventsQuery,
  CreateAttendanceEventInput,
  MyAttendanceDayDto,
  MyAttendanceStatsDto,
  PresenceQuery,
  PresenceTimeline,
  RecalculateAttendanceInput,
  SelfAttendanceEventInput,
  SelfAttendanceQuery,
} from '@nawba/shared';
import { punchDevice } from '../alerts/device-mark';
import { assertBranchAccess } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { isOwnRecord } from '../common/request-access';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildAttendanceDashboard,
  buildAttendanceEventWhere,
  resolveDashboardScope,
} from './attendance-dashboard';
import { loadAttendancePeriod } from './attendance-period';
import { buildPresenceTimeline } from './attendance-presence';
import {
  assertSelfEventOwner,
  assertSelfEventSequence,
  assertSelfTimestampBounds,
  buildSelfDateList,
  findSelfEventReceipt,
  loadMyDay,
  requireSelfEmployee,
  summarizeMyStats,
} from './attendance-self';
import {
  findAttendanceEmployee,
  findShiftAssignment,
  loadWindowEvents,
  organizationTimeZone,
  recalculateForEmployeeDate,
  resolveShiftDate,
  resolveShiftWindowInTimeZone,
  toEventDto,
} from './attendance.records';
import {
  addDays,
  dateRangeInTimeZone,
  shiftWindow,
  todayInTimeZone,
} from './attendance.time';

/** Accepted difference between two clocks. */
const CLOCK_DRIFT_MS = 5 * 60_000;

/** Orchestrates attendance recording, recalculation, dashboards, and self-service views. */
@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Records a manager/admin attendance event and recalculates the affected session. */
  async createEvent(input: CreateAttendanceEventInput, user: AuthUser) {
    const employee = await findAttendanceEmployee(this.prisma, input.employeeId);
    assertBranchAccess(user, employee.organizationId, employee.branchId);
    if (isOwnRecord(employee.id, user)) {
      throw new ForbiddenException('Punch yourself or ask for a correction');
    }

    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (occurredAt.getTime() > Date.now() + CLOCK_DRIFT_MS) {
      throw new BadRequestException('Attendance cannot be recorded in advance');
    }
    const event = await this.prisma.attendanceEvent.create({
      data: {
        organizationId: employee.organizationId,
        branchId: employee.branchId,
        employeeId: employee.id,
        type: input.type,
        // Sealed as typed by a manager, never as a scan or a badge.
        source: 'manual',
        occurredAt,
        reason: input.reason,
        createdByUserId: user.userId,
      },
    });

    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    const shiftDate = await resolveShiftDate(
      this.prisma,
      employee.id,
      occurredAt,
      timezone,
    );
    const session = await recalculateForEmployeeDate(
      this.prisma,
      employee,
      shiftDate,
      timezone,
    );

    return { event: toEventDto(event), session };
  }

  /** Lists up to 200 attendance events visible to the caller's role and scope. */
  async listEvents(
    query: AttendanceEventsQuery,
    user: AuthUser,
  ): Promise<AttendanceEventDto[]> {
    const where = await buildAttendanceEventWhere(this.prisma, query, user);
    const events = await this.prisma.attendanceEvent.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      take: 200,
    });
    return events.map(toEventDto);
  }

  /** Returns the daily attendance dashboard for the caller's branch or employee scope. */
  async getDashboard(
    query: AttendanceDashboardQuery,
    user: AuthUser,
  ): Promise<AttendanceDashboard> {
    const timezone = await organizationTimeZone(
      this.prisma,
      user.organizationId,
    );
    const date = query.date ?? todayInTimeZone(timezone);
    const scope = await resolveDashboardScope(this.prisma, query, user);
    return buildAttendanceDashboard(
      this.prisma,
      user.organizationId,
      date,
      timezone,
      scope,
    );
  }

  /** Returns planned shifts and recorded events of one day, in the dashboard's scope. */
  getPresence(query: PresenceQuery, user: AuthUser): Promise<PresenceTimeline> {
    return buildPresenceTimeline(this.prisma, query, user);
  }

  /** Counts unresolved attendance anomalies per employee over a closed payroll period. */
  async countPayrollIssues(
    organizationId: string,
    ids: string[],
    from: string,
    through: string,
  ) {
    const counts = new Map<string, number>();
    const timezone = await organizationTimeZone(this.prisma, organizationId);
    const now = new Date();
    const today = todayInTimeZone(timezone, now);
    const to = through < today ? through : today;
    if (!ids.length || from > to) return counts;

    const period = await loadAttendancePeriod(
      this.prisma,
      organizationId,
      ids,
      from,
      to,
      timezone,
    );
    const issueStatuses = new Set(['absent', 'missing_checkout', 'incomplete']);
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const forEmployee = period(date);
      for (const id of ids) {
        const day = forEmployee(id);
        if (day.shiftEnd && day.shiftEnd <= now && issueStatuses.has(day.status)) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
    }
    return counts;
  }

  /** Triggers an authorized session recalculation for an employee and date. */
  async recalculate(input: RecalculateAttendanceInput, user: AuthUser) {
    const employee = await findAttendanceEmployee(this.prisma, input.employeeId);
    assertBranchAccess(user, employee.organizationId, employee.branchId);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    return recalculateForEmployeeDate(this.prisma, employee, input.date, timezone);
  }

  /** Recalculates a derived session after a server-verified event (e.g., QR scan). */
  async recalculateVerifiedEmployee(employeeId: string, date: string) {
    const employee = await findAttendanceEmployee(this.prisma, employeeId);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    return recalculateForEmployeeDate(this.prisma, employee, date, timezone);
  }

  /** Resolves the shift date and margin window covering `at`, or null if unassigned. */
  async resolveShiftWindow(
    employeeId: string,
    at: Date,
  ): Promise<{ date: string; start: Date; end: Date } | null> {
    const employee = await findAttendanceEmployee(this.prisma, employeeId);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    return resolveShiftWindowInTimeZone(this.prisma, employeeId, at, timezone);
  }

  /** Records a self-service attendance event with idempotent offline-queue support. */
  async recordSelfEvent(input: SelfAttendanceEventInput, user: AuthUser) {
    assertSelfEventOwner(input.expectedOwner, user);
    const employee = await requireSelfEmployee(this.prisma, user);
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();

    if (input.expectedOwner && input.occurredAt) {
      const receipt = await findSelfEventReceipt(
        this.prisma,
        employee,
        input,
        user,
        occurredAt,
      );
      if (receipt) return receipt;
    }

    assertSelfTimestampBounds(occurredAt);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    const shiftDate = await resolveShiftDate(
      this.prisma,
      employee.id,
      occurredAt,
      timezone,
    );
    return this.persistSelfEvent(
      employee,
      input,
      user,
      occurredAt,
      shiftDate,
      timezone,
    );
  }

  /** Returns daily self-attendance records for up to 31 days. */
  async getMyAttendance(
    query: SelfAttendanceQuery,
    user: AuthUser,
  ): Promise<MyAttendanceDayDto[]> {
    const employee = await requireSelfEmployee(this.prisma, user);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    const dates = buildSelfDateList(query, todayInTimeZone(timezone));
    return Promise.all(
      dates.map((date) => loadMyDay(this.prisma, employee, date, timezone)),
    );
  }

  /** Returns today's self-attendance status and events for the active employee. */
  async getMyToday(user: AuthUser): Promise<MyAttendanceDayDto> {
    const employee = await requireSelfEmployee(this.prisma, user);
    const timezone = await organizationTimeZone(
      this.prisma,
      employee.organizationId,
    );
    return loadMyDay(this.prisma, employee, todayInTimeZone(timezone), timezone);
  }

  /** Summarizes self-attendance statistics over the requested date range. */
  async getMyStats(
    query: SelfAttendanceQuery,
    user: AuthUser,
  ): Promise<MyAttendanceStatsDto> {
    const days = await this.getMyAttendance(query, user);
    return summarizeMyStats(days, query);
  }

  private async persistSelfEvent(
    employee: Awaited<ReturnType<typeof requireSelfEmployee>>,
    input: SelfAttendanceEventInput,
    user: AuthUser,
    occurredAt: Date,
    shiftDate: string,
    timezone: string,
  ) {
    const assignment = await findShiftAssignment(
      this.prisma,
      employee.id,
      shiftDate,
    );
    const window = assignment
      ? shiftWindow(
          shiftDate,
          assignment.shift.startMinute,
          assignment.shift.endMinute,
          timezone,
        )
      : dateRangeInTimeZone(shiftDate, timezone);
    const events = await loadWindowEvents(this.prisma, employee.id, window);

    try {
      assertSelfEventSequence(input.type, events, occurredAt);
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
          ...punchDevice({
            organizationId: employee.organizationId,
            employeeId: employee.id,
          }),
        },
      });
      const session = await recalculateForEmployeeDate(
        this.prisma,
        employee,
        shiftDate,
        timezone,
      );
      return { event: toEventDto(event), session };
    } catch (error) {
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002';
      if (
        input.expectedOwner &&
        input.occurredAt &&
        (duplicate || error instanceof BadRequestException)
      ) {
        const receipt = await findSelfEventReceipt(
          this.prisma,
          employee,
          input,
          user,
          occurredAt,
        );
        if (receipt) return receipt;
      }
      if (duplicate) {
        throw new BadRequestException(
          'A duplicate attendance event already exists',
        );
      }
      throw error;
    }
  }
}
