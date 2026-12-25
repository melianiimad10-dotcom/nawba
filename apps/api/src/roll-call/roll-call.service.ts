import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { MarkPresentInput, RollCallDto, RollCallQuery } from '@nawba/shared';
import { resolveDashboardScope } from '../attendance/attendance-dashboard';
import { AttendanceService } from '../attendance/attendance.service';
import { assertBranchAccess } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { isOwnRecord } from '../common/request-access';
import { PrismaService } from '../prisma/prisma.service';
import { loadPersonDays, lockPerson, organizationDay } from './roll-call.day';
import { markingOf, rollCallState } from './roll-call.rules';
import { toRollCall } from './roll-call.view';

/** Two people may call the same class: one waits for the other. */
const TRANSACTION = { maxWait: 10_000, timeout: 10_000 };

export interface MarkPresentResult {
  marked: string[];
  /** Already in: nothing was written. */
  already: string[];
  /** Outside the hours of their shift: an arrival would not count. */
  closed: string[];
  /** The caller, who punches like everybody else: nothing was written. */
  own: string[];
}

/** Who is here, who is missing, and the arrivals recorded by hand. */
@Injectable()
export class RollCallService {
  constructor(private readonly prisma: PrismaService) {}

  /** The roll of one day, within the caller's organization or branch. */
  async read(query: RollCallQuery, user: AuthUser): Promise<RollCallDto> {
    const { organizationId } = user;
    const { branchId } = await resolveDashboardScope(
      this.prisma,
      { branchId: query.branchId },
      user,
    );
    const day = await organizationDay(this.prisma, organizationId, query.date);
    if (day.date > day.today) throw new BadRequestException('This day has not started');
    if (query.departmentId) await this.requireGroup(query.departmentId, organizationId, branchId);

    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId,
        ...(branchId ? { branchId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
        status: true,
        departmentId: true,
        department: { select: { name: true } },
        branch: { select: { id: true, name: true } },
      },
    });
    const ids = employees.map(({ id }) => id);
    const personDay = await loadPersonDays(this.prisma, day, ids, branchId);
    const people = employees
      .map((employee) => ({ employee, ...rollCallState(personDay(employee.id), day, day.now) }))
      // Those who left are no longer expected. A past arrival stays visible.
      .filter(({ employee, arrivedAt }) => employee.status === 'active' || arrivedAt !== null);
    const notes = await this.prisma.absenceNote.findMany({
      where: {
        organizationId,
        date: new Date(day.date),
        employeeId: { in: people.map(({ employee }) => employee.id) },
      },
    });
    return toRollCall(day, people, notes);
  }

  /**
   * Records an ordinary manual arrival, now, for each person not in yet. All
   * the rights are checked before the first one is written.
   */
  async markPresent(input: MarkPresentInput, user: AuthUser): Promise<MarkPresentResult> {
    const ids = [...new Set(input.employeeIds)];
    await this.assertCallable(ids, user);
    const day = await organizationDay(this.prisma, user.organizationId);
    const personDay = await loadPersonDays(this.prisma, day, ids);
    const result: MarkPresentResult = { marked: [], already: [], closed: [], own: [] };
    for (const id of ids) {
      if (isOwnRecord(id, user)) {
        result.own.push(id);
        continue;
      }
      const marking = markingOf(personDay(id), day, day.now);
      if (marking.kind !== 'open') result[marking.kind].push(id);
      else {
        const written = await this.recordArrival(id, marking.since, user);
        result[written ? 'marked' : 'already'].push(id);
      }
    }
    return result;
  }

  private async assertCallable(ids: string[], user: AuthUser): Promise<void> {
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: ids }, organizationId: user.organizationId },
      select: { branchId: true, status: true },
    });
    if (employees.length !== ids.length) throw new NotFoundException('Employee not found');
    for (const { branchId } of employees) {
      assertBranchAccess(user, user.organizationId, branchId);
    }
    if (employees.some(({ status }) => status !== 'active')) {
      throw new BadRequestException('Employee is not active');
    }
  }

  /**
   * The usual path for a manual event, in one short transaction per person:
   * sealed, stored with its author, and the day calculated again.
   */
  private recordArrival(employeeId: string, since: Date, user: AuthUser): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockPerson(tx, employeeId);
      const arrived = await tx.attendanceEvent.findFirst({
        where: { employeeId, type: 'check_in', occurredAt: { gte: since } },
        select: { id: true },
      });
      if (arrived) return false;
      const attendance = new AttendanceService(tx as unknown as PrismaService);
      await attendance.createEvent({ employeeId, type: 'check_in', reason: 'Roll call' }, user);
      return true;
    }, TRANSACTION);
  }

  private async requireGroup(id: string, organizationId: string, branchId?: string) {
    const group = await this.prisma.department.findFirst({
      where: { id, organizationId, ...(branchId ? { branchId } : {}) },
      select: { id: true },
    });
    if (!group) throw new NotFoundException('Department not found');
  }
}
