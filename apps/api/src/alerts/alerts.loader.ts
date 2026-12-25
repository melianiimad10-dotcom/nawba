import { UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ALERT_REFUSALS,
  type AlertInput,
  type AlertPeriod,
  type AlertPunch,
  type AlertRefusal,
} from '@nawba/shared';
import { addDays, dateRangeInTimeZone } from '../attendance/attendance.time';
import type { PrismaService } from '../prisma/prisma.service';

/** Beyond this, the caller is asked for a shorter period. */
export const MAX_RECORDS = 200_000;
/** Days read before and after, for presences and trips that cross the limit. */
const MARGIN_DAYS = 2;

type Row<T> = Omit<T, 'at' | 'recordedAt'> & { at: Date; recordedAt: Date };
const instant = (date: Date) =>
  Prisma.sql`(${date.toISOString()}::text::timestamptz AT TIME ZONE 'UTC')`;
const inMilliseconds = <T>(row: Row<T>) =>
  ({ ...row, at: row.at.getTime(), recordedAt: row.recordedAt.getTime() }) as T;

/** Whole months, so that a monthly rule gives one answer for any period. */
function loadedRange({ from, to }: AlertPeriod, timezone: string) {
  const first = `${from.slice(0, 7)}-01`;
  const next = `${addDays(`${to.slice(0, 7)}-01`, 31).slice(0, 7)}-01`;
  return {
    start: dateRangeInTimeZone(addDays(first, -MARGIN_DAYS), timezone).start,
    end: dateRangeInTimeZone(addDays(next, MARGIN_DAYS), timezone).start,
  };
}

/**
 * Reads what the rules need, in three queries whatever the number of events.
 * With `employeeId`: only that person's records, plus the punches sent from the
 * devices that person used.
 */
export async function loadAlertInput(
  prisma: PrismaService,
  organizationId: string,
  period: AlertPeriod,
  timezone: string,
  employeeId?: string,
) {
  const { start, end } = loadedRange(period, timezone);
  const branches = await prisma.branch.findMany({
    where: { organizationId },
    select: { id: true, name: true, latitude: true, longitude: true },
  });
  const ofPerson = employeeId
    ? Prisma.sql`AND (e."employeeId" = ${employeeId}::uuid OR d.device_mark IN (
        SELECT device_mark FROM punch_devices
        WHERE organization_id = ${organizationId}::uuid AND employee_id = ${employeeId}::uuid))`
    : Prisma.empty;
  const scanOfPerson = employeeId
    ? Prisma.sql`AND s."employeeId" = ${employeeId}::uuid`
    : Prisma.empty;
  const [punches, refusals] = await Promise.all([
    // The branch list lets PostgreSQL use the (organization, branch, time) index.
    prisma.$queryRaw<Row<AlertPunch>[]>`
      SELECT e.id, e."employeeId", e."branchId", e.type::text, e.source::text,
        e.occurred_at AS at, e.created_at AS "recordedAt",
        CASE WHEN e.source = 'manual' THEN e.created_by_user_id END AS "typedBy",
        u."employeeId" AS "typedByEmployee", d.device_mark AS device
      FROM attendance_events e
      LEFT JOIN punch_devices d ON d.event_id = e.id
      LEFT JOIN users u ON u.id = e.created_by_user_id AND e.source = 'manual'
      WHERE e."organizationId" = ${organizationId}::uuid
        AND e."branchId" = ANY(${branches.map(({ id }) => id)}::uuid[])
        AND e.occurred_at >= ${instant(start)} AND e.occurred_at < ${instant(end)}
        ${ofPerson}
      LIMIT ${MAX_RECORDS + 1}`,
    prisma.$queryRaw<Row<AlertRefusal>[]>`
      SELECT s.id, s."employeeId", s."branchId", p."branchId" AS "homeBranchId",
        s.result::text, s.occurred_at AS at, s.created_at AS "recordedAt"
      FROM attendance_qr_scans s JOIN employees p ON p.id = s."employeeId"
      WHERE s."organizationId" = ${organizationId}::uuid
        AND s.result::text = ANY(${[...ALERT_REFUSALS]}::text[])
        AND s.occurred_at >= ${instant(start)} AND s.occurred_at < ${instant(end)}
        ${scanOfPerson}
      LIMIT ${MAX_RECORDS + 1}`,
  ]);
  if (punches.length > MAX_RECORDS || refusals.length > MAX_RECORDS) {
    throw new UnprocessableEntityException('Too many records: choose a shorter period');
  }
  const input: AlertInput = {
    timezone,
    punches: punches.map((row) => inMilliseconds<AlertPunch>(row)),
    refusals: refusals.map((row) => inMilliseconds<AlertRefusal>(row)),
    places: new Map(branches.map((branch) => [branch.id, branch])),
  };
  return { input, branchNames: new Map(branches.map(({ id, name }) => [id, name])) };
}
