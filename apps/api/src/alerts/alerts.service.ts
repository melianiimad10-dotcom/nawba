import { createHash, randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ALERT_RULES,
  ALERT_SEVERITIES,
  findAlerts,
  localClock,
  type AlertDto,
  type AlertPeriod,
  type AlertsDto,
  type AlertsQuery,
  type MyAlertDto,
  type ReviewAlertInput,
} from '@nawba/shared';
import { organizationTimeZone } from '../attendance/attendance.records';
import { auditActor } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { managedBranch, reviewBlock, visibleInBranch } from './alerts.access';
import { loadAlertInput } from './alerts.loader';
import {
  recordsOf,
  toAlertDto,
  toMyAlertDto,
  type KeyedAlert,
  type Names,
} from './alerts.view';

/** Alerts sent in one answer, the first to read first. */
const MAX_ALERTS = 200;
const DUPLICATE = 'P2002';
const severityRank = (alert: KeyedAlert) => ALERT_SEVERITIES.indexOf(ALERT_RULES[alert.rule]);
const lastAt = (alert: KeyedAlert) => Math.max(...recordsOf(alert).map(({ at }) => at));

/**
 * Computes the alerts from the punches at each reading: only the conclusions are
 * stored. Nothing here writes to attendance or payroll.
 */
@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Alerts of the organization, or of the branch a manager is limited to. */
  async list(query: AlertsQuery, user: AuthUser): Promise<AlertsDto<AlertDto>> {
    const limit = managedBranch(user, query.branchId);
    const { alerts, timezone, branches } = await this.compute(query, user.organizationId);
    if (query.branchId && !branches.has(query.branchId)) {
      throw new ForbiddenException('Branch access denied');
    }
    const visible = alerts.filter(
      (alert) =>
        visibleInBranch(alert, limit) &&
        (!query.branchId || alert.branchIds.includes(query.branchId)),
    );
    const shown = visible.slice(0, MAX_ALERTS);
    const names = await this.names(shown, branches, user.organizationId);
    return {
      from: query.from,
      to: query.to,
      timezone,
      alerts: shown.map((alert) => toAlertDto(alert, names, user)),
      total: visible.length,
    };
  }

  /** Alerts about the caller, with the conclusions and without any other name. */
  async mine(period: AlertPeriod, user: AuthUser): Promise<AlertsDto<MyAlertDto>> {
    const { employeeId, organizationId } = user;
    if (!employeeId) throw new ForbiddenException('Employee account is not linked');
    const { alerts, timezone, branches } = await this.compute(
      period,
      organizationId,
      employeeId,
    );
    const shown = alerts.slice(0, MAX_ALERTS);
    return {
      from: period.from,
      to: period.to,
      timezone,
      alerts: shown.map((alert) => toMyAlertDto(alert, branches, employeeId)),
      total: alerts.length,
    };
  }

  /** One conclusion per alert, with its audit entry. The database refuses a second one. */
  async review(input: ReviewAlertInput, user: AuthUser): Promise<{ id: string }> {
    const limit = managedBranch(user);
    const { organizationId } = user;
    const { alerts } = await this.compute(input, organizationId);
    const alert = alerts.find(({ key }) => key === input.key);
    if (!alert || !visibleInBranch(alert, limit)) {
      throw new NotFoundException('This alert no longer exists');
    }
    if (reviewBlock(alert, user)) {
      throw new ForbiddenException('Nobody concludes about themselves or their own typing');
    }
    const id = randomUUID();
    const { key, verdict, note } = input;
    try {
      await this.prisma.$transaction([
        this.prisma.alertReview.create({
          data: { id, organizationId, alertKey: key, verdict, note, userId: user.userId },
        }),
        this.prisma.auditLog.create({
          data: {
            organizationId,
            branchId: alert.branchIds.length === 1 ? alert.branchIds[0] : null,
            ...auditActor(user),
            action: 'alert.reviewed',
            entityType: 'alert',
            entityId: id,
            reason: note,
            after: { verdict, rule: alert.rule, alertKey: key },
          },
        }),
      ]);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === DUPLICATE) {
        throw new ConflictException('This alert already has a conclusion');
      }
      throw error;
    }
    return { id };
  }

  private async compute(period: AlertPeriod, organizationId: string, employeeId?: string) {
    const timezone = await organizationTimeZone(this.prisma, organizationId);
    const { input, branchNames } = await loadAlertInput(
      this.prisma,
      organizationId,
      period,
      timezone,
      employeeId,
    );
    const clock = localClock(timezone);
    const inPeriod = (at: number) => {
      const date = clock(at).slice(0, 10);
      return date >= period.from && date <= period.to;
    };
    const keyed: KeyedAlert[] = findAlerts(input)
      .filter(
        (alert) =>
          (!employeeId || alert.people.includes(employeeId)) &&
          recordsOf(alert).some(({ at }) => inPeriod(at)),
      )
      .map((alert) => ({
        ...alert,
        key: createHash('sha256').update(`${organizationId}|${alert.identity}`).digest('hex'),
      }));
    const reviews = await this.prisma.alertReview.findMany({
      where: { organizationId, alertKey: { in: keyed.map(({ key }) => key) } },
      include: { user: { select: { fullName: true } } },
    });
    const byKey = new Map(reviews.map((review) => [review.alertKey, review]));
    const shown = new Set(keyed.map(({ identity }) => identity));
    const alerts = keyed
      .map((alert) => ({ ...alert, review: byKey.get(alert.key) }))
      // Said once by the broader alert, unless somebody already concluded on it.
      .filter(({ coveredBy, review }) => review || !coveredBy || !shown.has(coveredBy))
      .sort((a, b) => severityRank(a) - severityRank(b) || lastAt(b) - lastAt(a));
    return { alerts, timezone, branches: branchNames };
  }

  private async names(
    alerts: KeyedAlert[],
    branches: Names['branches'],
    organizationId: string,
  ): Promise<Names> {
    const people = new Set(alerts.flatMap((alert) => alert.people));
    const accounts = new Set(
      alerts.flatMap((alert) => alert.punches.flatMap(({ typedBy }) => typedBy ?? [])),
    );
    const select = { id: true, fullName: true };
    const [employees, users] = await Promise.all([
      this.prisma.employee.findMany({ where: { organizationId, id: { in: [...people] } }, select }),
      this.prisma.user.findMany({ where: { organizationId, id: { in: [...accounts] } }, select }),
    ]);
    const map = (rows: { id: string; fullName: string }[]) =>
      new Map(rows.map(({ id, fullName }) => [id, fullName]));
    return { branches, people: map(employees), accounts: map(users) };
  }
}
