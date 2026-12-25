import { Prisma } from '@prisma/client';
import {
  iso,
  MAX_ROWS,
  readRows,
  type Db,
  type Owner,
  type PartRows,
} from './my-data.reader';

type Row = Record<string, unknown>;
const CHUNK = 500;

/**
 * Values that may leave the audit log, by type of entry. Anything else, such
 * as the identifier of a colleague in a swap, stays out.
 */
const DETAILS: Record<string, readonly string[]> = {
  user: ['status', 'roles'],
  employee: [
    'employeeNumber',
    'fullName',
    'email',
    'phone',
    'address',
    'emergencyContactName',
    'emergencyContactPhone',
    'jobTitle',
    'employmentType',
    'status',
  ],
  attendance_adjustment: ['type', 'occurredAt', 'status', 'note'],
  leave_request: ['leaveType', 'startDate', 'endDate', 'days', 'status', 'note'],
  overtime_request: ['date', 'minutes', 'status', 'note'],
  shift_assignment: ['effectiveFrom', 'effectiveTo'],
  shift_swap: ['from', 'to', 'status', 'note'],
  hr_record: ['stage', 'archived', 'revision'],
};
/** Their reason is already in the part that lists the request. */
const REQUESTS = ['attendance_adjustment', 'leave_request', 'overtime_request', 'shift_swap'];

/** Keeps the allowed values of an audit entry about this person. */
export function allowedDetails(
  entityType: string,
  value: Prisma.JsonValue,
): Record<string, Prisma.JsonValue> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const kept = (DETAILS[entityType] ?? []).flatMap((key) => {
    const found = value[key];
    return found === undefined ? [] : [[key, found] as const];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

/** True for an entry about the owner, rather than only written by them. */
function aboutOwner({ userId, employeeId }: Owner): Prisma.Sql {
  return Prisma.sql`(
    (entity_type = 'user' AND entity_id = ${userId}::uuid)
    OR (entity_type = 'employee' AND entity_id = ${employeeId}::uuid)
    OR (entity_type = 'attendance_adjustment' AND entity_id IN
      (SELECT id FROM attendance_adjustments WHERE "employeeId" = ${employeeId}::uuid))
    OR (entity_type = 'leave_request' AND entity_id IN
      (SELECT id FROM leave_requests WHERE "employeeId" = ${employeeId}::uuid))
    OR (entity_type = 'overtime_request' AND entity_id IN
      (SELECT id FROM overtime_requests WHERE "employeeId" = ${employeeId}::uuid))
    OR (entity_type = 'shift_assignment' AND entity_id IN
      (SELECT id FROM shift_assignments WHERE "employeeId" = ${employeeId}::uuid))
    OR (entity_type = 'shift_swap' AND entity_id IN
      (SELECT id FROM shift_swaps
       WHERE requester_id = ${employeeId}::uuid OR colleague_id = ${employeeId}::uuid))
    OR (entity_type = 'hr_record' AND entity_id IN
      (SELECT id FROM hr_records WHERE "employeeId" = ${employeeId}::uuid))
  )`;
}

/** Audit entries written by the owner or about their file, newest first. */
export async function readActivity(db: Db, owner: Owner): Promise<PartRows<Row>> {
  const { organizationId, userId } = owner;
  const about = aboutOwner(owner);
  const scope = Prisma.sql`"organizationId" = ${organizationId}::uuid
    AND ("actorUserId" = ${userId}::uuid OR ${about})`;
  const [{ total }] = await db.$queryRaw<{ total: number }[]>`
    SELECT count(*)::int AS total FROM audit_logs WHERE ${scope}`;
  const found = await db.$queryRaw<{ id: string; about: boolean }[]>`
    SELECT id, coalesce(${about}, false) AS about FROM audit_logs WHERE ${scope}
    ORDER BY created_at DESC, id DESC LIMIT ${MAX_ROWS}`;
  const items: Row[] = [];
  for (let start = 0; start < found.length; start += CHUNK) {
    const part = found.slice(start, start + CHUNK);
    const rows = await db.auditLog.findMany({ where: { id: { in: part.map(({ id }) => id) } } });
    const byId = new Map(rows.map((row) => [row.id, row]));
    items.push(
      ...part.flatMap(({ id, about: concernsOwner }) => {
        const row = byId.get(id);
        return row ? [describeEntry(row, concernsOwner, userId)] : [];
      }),
    );
  }
  return { total, items };
}

type AuditRow = Prisma.AuditLogGetPayload<object>;

function describeEntry(row: AuditRow, about: boolean, me: string): Row {
  const hidden = row.reason !== null && !REQUESTS.includes(row.entityType);
  return {
    at: iso(row.createdAt),
    action: row.action,
    entity: row.entityType,
    aboutMe: about,
    by: row.actorUserId === me ? 'self' : (row.actorRole ?? null),
    before: about ? allowedDetails(row.entityType, row.before) : null,
    after: about ? allowedDetails(row.entityType, row.after) : null,
    withheld: hidden ? ['reason'] : [],
  };
}

/** Who opened the owner's file, by role as on the page « Accès à mon dossier ». */
export function readFileViews(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  return openings(db, { organizationId, employeeId });
}

/** Files of others the owner opened. Whose file it was is not said. */
export function readOpenedFiles(
  db: Db,
  { organizationId, userId }: Owner,
): Promise<PartRows<Row>> {
  return openings(db, { organizationId, userId });
}

function openings(db: Db, where: Prisma.EmployeeFileViewWhereInput) {
  return readRows(
    () => db.employeeFileView.count({ where }),
    (batch) =>
      db.employeeFileView.findMany({
        where,
        ...batch,
        orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
        select: { id: true, section: true, viewerRole: true, openedAt: true },
      }),
    (rows) =>
      rows.map(({ section, viewerRole, openedAt }) => ({
        openedAt: iso(openedAt),
        section,
        viewerRole,
      })),
  );
}

export function readCameraViews(
  db: Db,
  { organizationId, userId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, userId };
  return readRows(
    () => db.cameraAccess.count({ where }),
    (batch) =>
      db.cameraAccess.findMany({
        where,
        ...batch,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          purpose: true,
          startedAt: true,
          lastSeenAt: true,
          endedAt: true,
          camera: { select: { name: true } },
          branch: { select: { name: true } },
        },
      }),
    (rows) =>
      rows.map((row) => ({
        camera: row.camera.name,
        branch: row.branch.name,
        purpose: row.purpose,
        startedAt: iso(row.startedAt),
        lastSeenAt: iso(row.lastSeenAt),
        endedAt: iso(row.endedAt),
      })),
  );
}
