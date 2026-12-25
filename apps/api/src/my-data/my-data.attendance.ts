import type { MyDataEvent } from '@nawba/shared';
import { isLedgerRowIntact } from '../ledger/ledger.format';
import type { LedgerSigner } from '../ledger/ledger.signer';
import {
  day,
  iso,
  readRows,
  type Db,
  type Owner,
  type PartRows,
  type People,
} from './my-data.reader';

type Row = Record<string, unknown>;
const BRANCH = { select: { name: true } } as const;

/** Punches with their register entry and a receipt signed for each. */
export function readEvents(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
  signer: LedgerSigner,
): Promise<PartRows<MyDataEvent>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.attendanceEvent.count({ where }),
    (batch) =>
      db.attendanceEvent.findMany({
        where,
        ...batch,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        include: { branch: BRANCH },
      }),
    async (rows) => {
      const entries = await db.attendanceLedger.findMany({
        where: { ...where, eventId: { in: rows.map(({ id }) => id) } },
      });
      const byEvent = new Map(entries.map((entry) => [entry.eventId, entry]));
      const who = await people.load(rows.map((row) => row.createdByUserId));
      return rows.map((row) => {
        const entry = byEvent.get(row.id);
        return {
          id: row.id,
          type: row.type,
          source: row.source,
          occurredAt: row.occurredAt.toISOString(),
          recordedAt: row.createdAt.toISOString(),
          recordedBy: who(row.createdByUserId),
          branch: row.branch.name,
          deviceId: row.deviceId,
          reason: row.reason,
          proof: entry
            ? {
                entry: entry.seq,
                recordedAt: entry.createdAt.toISOString(),
                receipt: isLedgerRowIntact(entry) ? signer.receipt(entry) : null,
              }
            : null,
        };
      });
    },
  );
}

export function readDays(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.attendanceSession.count({ where }),
    (batch) =>
      db.attendanceSession.findMany({
        where,
        ...batch,
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        include: { branch: BRANCH },
      }),
    (rows) =>
      rows.map((row) => ({
        date: day(row.date),
        status: row.status,
        checkInAt: iso(row.checkInAt),
        checkOutAt: iso(row.checkOutAt),
        workedMinutes: row.workedMinutes,
        breakMinutes: row.breakMinutes,
        lateMinutes: row.lateMinutes,
        earlyLeaveMinutes: row.earlyLeaveMinutes,
        branch: row.branch.name,
        calculatedAt: iso(row.calculatedAt),
      })),
  );
}

export function readScans(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.attendanceQrScan.count({ where }),
    (batch) =>
      db.attendanceQrScan.findMany({
        where,
        ...batch,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        include: { branch: BRANCH },
      }),
    (rows) =>
      rows.map((row) => ({
        occurredAt: iso(row.occurredAt),
        action: row.action,
        result: row.result,
        reason: row.reason,
        branch: row.branch?.name ?? null,
        eventId: row.eventId,
      })),
  );
}

export function readShifts(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.shiftAssignment.count({ where }),
    (batch) =>
      db.shiftAssignment.findMany({
        where,
        ...batch,
        orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
        include: { branch: BRANCH, shift: true },
      }),
    (rows) =>
      rows.map(({ shift, branch, ...row }) => ({
        from: day(row.effectiveFrom),
        to: day(row.effectiveTo),
        branch: branch.name,
        shift: shift.name,
        startsAt: clock(shift.startMinute),
        endsAt: clock(shift.endMinute),
        breakMinutes: shift.breakMinutes,
        graceMinutes: shift.graceMinutes,
        /** 0 is Sunday. */
        workingDays: shift.workingDays,
        assignedAt: iso(row.createdAt),
      })),
  );
}

/** Minutes after midnight as local time of the organization. */
export function clock(minutes: number): string {
  const inDay = ((minutes % 1440) + 1440) % 1440;
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(Math.floor(inDay / 60))}:${two(inDay % 60)}`;
}
