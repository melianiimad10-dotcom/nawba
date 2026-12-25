import { day, iso, readRows, type Db, type Owner, type PartRows } from './my-data.reader';

type Row = Record<string, unknown>;

/** The sign-in account. Hashes, secrets and counters of codes are not read. */
export async function readAccount(db: Db, { userId }: Owner): Promise<PartRows<Row>> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      email: true,
      fullName: true,
      status: true,
      failedLoginAttempts: true,
      lastLoginAt: true,
      passwordChangedAt: true,
      mfaEnabledAt: true,
      createdAt: true,
      updatedAt: true,
      branch: { select: { name: true } },
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
  const { userRoles, branch, mfaEnabledAt, failedLoginAttempts, ...account } = user;
  const item = {
    ...account,
    branch: branch?.name ?? null,
    roles: userRoles.map(({ role }) => role.name).sort(),
    failedSignIns: failedLoginAttempts,
    twoStepSignInSince: mfaEnabledAt,
  };
  return { total: 1, items: [item] };
}

export async function readEmployee(db: Db, { employeeId }: Owner): Promise<PartRows<Row>> {
  const employee = await db.employee.findUniqueOrThrow({
    where: { id: employeeId },
    select: {
      employeeNumber: true,
      fullName: true,
      email: true,
      phone: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
      jobTitle: true,
      employmentType: true,
      status: true,
      startDate: true,
      createdAt: true,
      updatedAt: true,
      branch: { select: { name: true } },
      department: { select: { name: true } },
    },
  });
  const { branch, department, startDate, ...record } = employee;
  const item = {
    ...record,
    startDate: day(startDate),
    branch: branch.name,
    department: department?.name ?? null,
  };
  return { total: 1, items: [item] };
}

/** Every device session, ended or not. Its identifier is part of the token. */
export function readDevices(db: Db, { userId, sessionId }: Owner): Promise<PartRows<Row>> {
  const where = { userId };
  return readRows(
    () => db.userSession.count({ where }),
    (batch) =>
      db.userSession.findMany({
        where,
        ...batch,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    (rows) =>
      rows.map((row) => ({
        device: row.device,
        signedInAt: iso(row.createdAt),
        lastSeenAt: iso(row.lastSeenAt),
        expiresAt: iso(row.expiresAt),
        signedOutAt: iso(row.revokedAt),
        current: row.id === sessionId,
      })),
  );
}

export function readPasswordResets(db: Db, { userId }: Owner): Promise<PartRows<Row>> {
  const where = { userId };
  return readRows(
    () => db.passwordResetToken.count({ where }),
    (batch) =>
      db.passwordResetToken.findMany({
        where,
        ...batch,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, createdAt: true, expiresAt: true, usedAt: true },
      }),
    (rows) => rows.map(({ id: _id, ...dates }) => dates),
  );
}

/** Of the attached data, only the answer's note is about this person. */
export function readNotifications(db: Db, { userId }: Owner): Promise<PartRows<Row>> {
  const where = { userId };
  return readRows(
    () => db.notification.count({ where }),
    (batch) =>
      db.notification.findMany({
        where,
        ...batch,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    (rows) =>
      rows.map(({ kind, data, createdAt, readAt }) => {
        const values = (data ?? {}) as Record<string, unknown>;
        return {
          kind,
          note: typeof values.note === 'string' ? values.note : null,
          createdAt: iso(createdAt),
          readAt: iso(readAt),
          withheld: 'employeeName' in values ? ['employeeName'] : [],
        };
      }),
  );
}
