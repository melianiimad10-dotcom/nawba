import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { hrRoles, isClosed } from '@nawba/shared';
import { loadAttendancePeriod } from '../attendance/attendance-period';
import { LATE_WINDOW_MINUTES } from '../attendance/attendance.calculator';
import { addDays, todayInTimeZone } from '../attendance/attendance.time';
import { PrismaService } from '../prisma/prisma.service';

const SWEEP_INTERVAL_MS = 10 * 60_000;
/** A shift and its margin may end two calendar days after it is dated. */
const DAYS_BACK = 2;
/** Same delay as the « soon » mark of the HR page. */
const DEADLINE_DAYS = 30;
const DEADLINE_KINDS = ['contract', 'document'];

interface Reminder {
  userId: string;
  kind: string;
  key: string;
  data: Prisma.InputJsonObject;
}

interface Tenant {
  id: string;
  timezone: string;
}

/**
 * Tells people what nobody did: an exit that was never recorded, a contract or
 * a document about to expire. Each pass finds everything again; a unique key
 * per person keeps a single notification, even with several API instances.
 */
@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersService.name);
  private timer?: NodeJS.Timeout;
  private sweeping = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** One organization that fails does not stop the others. */
  async sweep(now = new Date()): Promise<void> {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      const tenants = await this.prisma.organization.findMany({
        select: { id: true, timezone: true },
      });
      for (const tenant of tenants) {
        await this.remind(tenant, now).catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : 'unknown';
          this.logger.warn(`Reminders of ${tenant.id} postponed: ${reason}`);
        });
      }
    } catch {
      this.logger.warn('Reminders postponed: the database did not answer');
    } finally {
      this.sweeping = false;
    }
  }

  /** Writes what is missing for one organization and returns how many. */
  async remind(tenant: Tenant, now: Date): Promise<number> {
    const reminders = [...(await this.missingExits(tenant, now)), ...(await this.deadlines(tenant, now))];
    if (reminders.length === 0) return 0;
    const { count } = await this.prisma.notification.createMany({
      data: reminders.map(({ key, ...reminder }) => ({
        ...reminder,
        organizationId: tenant.id,
        dedupeKey: key,
      })),
      skipDuplicates: true,
    });
    return count;
  }

  private async usersWith(organizationId: string, roles: readonly string[], branchId?: string) {
    const users = await this.prisma.user.findMany({
      where: {
        organizationId,
        status: 'active',
        ...(branchId ? { branchId } : {}),
        userRoles: { some: { organizationId, role: { name: { in: [...roles] } } } },
      },
      select: { id: true },
    });
    return users.map(({ id }) => id);
  }

  /**
   * An exit is missing once it can no longer be recorded for the shift. The
   * person is told, so that they ask for a correction. Managers get one figure
   * per branch and day, when every shift of that day is closed.
   */
  private async missingExits({ id, timezone }: Tenant, now: Date): Promise<Reminder[]> {
    const employees = await this.prisma.employee.findMany({
      where: { organizationId: id, status: 'active' },
      select: {
        id: true,
        branch: { select: { id: true, name: true } },
        user: { select: { id: true, status: true } },
      },
    });
    if (employees.length === 0) return [];
    const today = todayInTimeZone(timezone, now);
    const from = addDays(today, -DAYS_BACK);
    const ids = employees.map((employee) => employee.id);
    const period = await loadAttendancePeriod(this.prisma, id, ids, from, today, timezone);
    const reminders: Reminder[] = [];
    const recipients = new Map<string, string[]>();
    const notifyManagers = async (branchId: string, name: string, missing: number, date: string) => {
      const users = recipients.get(branchId) ?? (await this.managersOf(id, branchId));
      recipients.set(branchId, users);
      for (const userId of users) {
        reminders.push({
          userId,
          kind: 'attendance.missing_checkouts',
          key: `missing_checkouts:${branchId}:${date}`,
          data: { date, count: missing, branchName: name },
        });
      }
    };
    for (let date = from; date <= today; date = addDays(date, 1)) {
      const forEmployee = period(date);
      const branches = new Map<string, { name: string; missing: number; open: boolean }>();
      for (const { id: employeeId, branch, user } of employees) {
        const { shiftEnd, status } = forEmployee(employeeId);
        if (!shiftEnd) continue;
        const day = branches.get(branch.id) ?? { name: branch.name, missing: 0, open: false };
        branches.set(branch.id, day);
        if (now.getTime() <= shiftEnd.getTime() + LATE_WINDOW_MINUTES * 60_000) {
          day.open = true;
          continue;
        }
        if (status !== 'missing_checkout') continue;
        day.missing += 1;
        if (user?.status !== 'active') continue;
        reminders.push({
          userId: user.id,
          kind: 'attendance.missing_checkout',
          key: `missing_checkout:${date}`,
          data: { date },
        });
      }
      for (const [branchId, { name, missing, open }] of branches) {
        if (open || missing === 0) continue;
        await notifyManagers(branchId, name, missing, date);
      }
    }
    return reminders;
  }

  /** The managers of the branch, or those above when it has none. */
  private async managersOf(organizationId: string, branchId: string): Promise<string[]> {
    const own = await this.usersWith(organizationId, ['branch_manager'], branchId);
    return own.length > 0 ? own : this.usersWith(organizationId, hrRoles);
  }

  /** Open contracts and documents due within a month, or late by less than one. */
  private async deadlines({ id, timezone }: Tenant, now: Date): Promise<Reminder[]> {
    const today = todayInTimeZone(timezone, now);
    const records = await this.prisma.hrRecord.findMany({
      where: {
        organizationId: id,
        archived: false,
        kind: { in: DEADLINE_KINDS },
        due: {
          gte: new Date(addDays(today, -DEADLINE_DAYS)),
          lte: new Date(addDays(today, DEADLINE_DAYS)),
        },
      },
      select: {
        id: true,
        kind: true,
        title: true,
        stage: true,
        due: true,
        employee: { select: { fullName: true } },
      },
    });
    const open = records.filter(({ stage }) => !isClosed(stage));
    if (open.length === 0) return [];
    const users = await this.usersWith(id, hrRoles);
    return open.flatMap(({ id: recordId, kind, title, due, employee }) => {
      const date = due?.toISOString().slice(0, 10) ?? '';
      return users.map((userId) => ({
        userId,
        kind: `hr.deadline.${kind}`,
        // A new date is a new deadline.
        key: `deadline:${recordId}:${date}`,
        data: { recordId, title, due: date, employeeName: employee?.fullName ?? null },
      }));
    });
  }
}
