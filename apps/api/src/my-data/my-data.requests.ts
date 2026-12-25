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
const NEWEST = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

interface Request {
  reason: string;
  status: string;
  requestedByUserId: string;
  decidedByUserId: string | null;
  decisionNote: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  branch: { name: string };
}

/** What a correction, a leave and an overtime request have in common. */
async function describeRequests(rows: Request[], people: People) {
  const who = await people.load(
    rows.flatMap((row) => [row.requestedByUserId, row.decidedByUserId]),
  );
  return (row: Request) => ({
    reason: row.reason,
    status: row.status,
    branch: row.branch.name,
    requestedAt: iso(row.createdAt),
    requestedBy: who(row.requestedByUserId),
    decidedAt: iso(row.decidedAt),
    decidedBy: who(row.decidedByUserId),
    decisionNote: row.decisionNote,
  });
}

export function readCorrections(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.attendanceAdjustment.count({ where }),
    (batch) =>
      db.attendanceAdjustment.findMany({
        where,
        ...batch,
        orderBy: NEWEST,
        include: { branch: BRANCH },
      }),
    async (rows) => {
      const common = await describeRequests(rows, people);
      return rows.map((row) => ({
        type: row.type,
        occurredAt: iso(row.occurredAt),
        ...common(row),
      }));
    },
  );
}

export function readLeave(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.leaveRequest.count({ where }),
    (batch) =>
      db.leaveRequest.findMany({
        where,
        ...batch,
        orderBy: NEWEST,
        include: { branch: BRANCH, leaveType: true },
      }),
    async (rows) => {
      const common = await describeRequests(rows, people);
      return rows.map((row) => ({
        leaveType: row.leaveType.name,
        paidLeave: row.leaveType.paid,
        from: day(row.startDate),
        to: day(row.endDate),
        days: row.days,
        ...common(row),
      }));
    },
  );
}

export function readBalances(
  db: Db,
  { organizationId, employeeId }: Owner,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.leaveBalance.count({ where }),
    (batch) =>
      db.leaveBalance.findMany({
        where,
        ...batch,
        orderBy: [{ year: 'desc' }, { id: 'desc' }],
        include: { leaveType: true },
      }),
    (rows) =>
      rows.map(({ year, leaveType, entitledDays, usedDays }) => ({
        year,
        leaveType: leaveType.name,
        entitledDays,
        usedDays,
      })),
  );
}

export function readOvertime(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.overtimeRequest.count({ where }),
    (batch) =>
      db.overtimeRequest.findMany({
        where,
        ...batch,
        orderBy: NEWEST,
        include: { branch: BRANCH },
      }),
    async (rows) => {
      const common = await describeRequests(rows, people);
      return rows.map((row) => ({
        date: day(row.date),
        minutes: row.minutes,
        ...common(row),
      }));
    },
  );
}

/** Written at roll call by a manager; the person has the right to read it. */
export function readAbsences(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<Row>> {
  const where = { organizationId, employeeId };
  return readRows(
    () => db.absenceNote.count({ where }),
    (batch) => db.absenceNote.findMany({ where, ...batch, orderBy: NEWEST }),
    async (rows) => {
      const who = await people.load(rows.map(({ userId }) => userId));
      return rows.map((row) => ({
        date: day(row.date),
        reason: row.reason,
        justified: row.justified,
        note: row.note,
        writtenBy: who(row.userId),
        updatedAt: iso(row.updatedAt),
      }));
    },
  );
}

/** The other side of a swap is a colleague: no name, and not their reason. */
export function readSwaps(
  db: Db,
  { organizationId, employeeId }: Owner,
  people: People,
): Promise<PartRows<Row>> {
  const where = {
    organizationId,
    OR: [{ requesterId: employeeId }, { colleagueId: employeeId }],
  };
  return readRows(
    () => db.shiftSwap.count({ where }),
    (batch) =>
      db.shiftSwap.findMany({
        where,
        ...batch,
        orderBy: NEWEST,
        include: { branch: BRANCH },
      }),
    async (rows) => {
      const who = await people.load(rows.map((row) => row.decidedByUserId));
      return rows.map((row) => {
        const asked = row.requesterId === employeeId;
        return {
          mySide: asked ? 'requester' : 'colleague',
          otherSide: asked ? 'colleague' : 'requester',
          from: day(row.fromDate),
          to: day(row.toDate),
          status: row.status,
          branch: row.branch.name,
          reason: asked ? row.reason : null,
          requestedAt: iso(row.createdAt),
          answeredAt: iso(row.answeredAt),
          decidedAt: iso(row.decidedAt),
          decidedBy: who(row.decidedByUserId),
          decisionNote: row.decisionNote,
          withheld: asked ? [] : ['reason'],
        };
      });
    },
  );
}
