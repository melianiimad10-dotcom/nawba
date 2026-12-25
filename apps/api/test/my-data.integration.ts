import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { MY_DATA_PARTS, type MyDataDocument } from '@nawba/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { LedgerSigner } from '../src/ledger/ledger.signer';
import { PrismaService } from '../src/prisma/prisma.service';

type Auth = { Authorization: string };
type Account = { id: string; email: string; auth: Auth };
const PASSWORD = randomBytes(12).toString('hex');
const PROTECTED = [
  'employee_file_views',
  'audit_logs',
  'payroll_revisions',
  'payroll_slips',
  'attendance_events',
  'attendance_ledger',
  'camera_accesses',
];
/** Names of columns, in both spellings, that must never be a key of the file. */
const FORBIDDEN_KEYS = [
  'passwordHash',
  'mfaSecret',
  'mfaRecoveryHashes',
  'mfaLastStep',
  'tokenVersion',
  'tokenHash',
  'tokenId',
  'sessionId',
  'clientRequestId',
  'encryptedUrl',
  'digest',
  'requesterId',
  'colleagueId',
  'employeeName',
  'viewerName',
  'actorUserId',
  'createdByUserId',
  'decidedByUserId',
  'detail',
  'steps',
];

/** Every key used anywhere in the document. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]);
}

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Copy of one’s own data against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordHash: string;
  const organizationIds: string[] = [];

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    process.env.LOGIN_RATE_LIMIT_MAX = '12';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
    passwordHash = await hash(PASSWORD, 4);
  }, 60_000);

  afterAll(async () => {
    const where = { organizationId: { in: organizationIds } };
    try {
      // These registers refuse deletions: one transaction restores the protections.
      await prisma.$transaction(async (tx) => {
        const triggers = async (state: 'DISABLE' | 'ENABLE') => {
          for (const table of PROTECTED)
            await tx.$executeRawUnsafe(`ALTER TABLE ${table} ${state} TRIGGER USER`);
        };
        await triggers('DISABLE');
        await tx.employeeFileView.deleteMany({ where });
        await tx.cameraAccess.deleteMany({ where });
        await tx.auditLog.deleteMany({ where });
        await tx.payrollRevision.deleteMany({ where });
        await tx.payrollSlip.deleteMany({ where });
        await tx.attendanceLedger.deleteMany({ where });
        await tx.attendanceEvent.deleteMany({ where });
        await triggers('ENABLE');
      });
      await prisma.camera.deleteMany({ where });
      await prisma.attendanceQrScan.deleteMany({ where });
      await prisma.attendanceSession.deleteMany({ where });
      await prisma.attendanceAdjustment.deleteMany({ where });
      await prisma.leaveRequest.deleteMany({ where });
      await prisma.leaveBalance.deleteMany({ where });
      await prisma.leaveType.deleteMany({ where });
      await prisma.overtimeRequest.deleteMany({ where });
      await prisma.shiftSwap.deleteMany({ where });
      await prisma.absenceNote.deleteMany({ where });
    await prisma.shiftAssignment.deleteMany({ where });
      await prisma.shift.deleteMany({ where });
      await prisma.hrRecord.deleteMany({ where });
      await prisma.user.deleteMany({ where });
      await prisma.role.deleteMany({ where });
      await prisma.employee.deleteMany({ where });
      await prisma.branch.deleteMany({ where });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    } finally {
      await app?.close();
    }
  }, 60_000);

  const ask = (auth: Auth, body: object = { password: PASSWORD }) =>
    request(app.getHttpServer()).post('/api/my-data/export').set(auth).send(body);

  async function account(
    organizationId: string,
    role: string,
    fullName: string,
    employee?: { id: string; branchId: string },
  ): Promise<Account> {
    const key = { organizationId, name: role };
    const { id: roleId } =
      (await prisma.role.findFirst({ where: key })) ??
      (await prisma.role.create({ data: key }));
    const user = await prisma.user.create({
      data: {
        organizationId,
        branchId: employee?.branchId,
        employeeId: employee?.id,
        email: `copy-${randomUUID()}@example.test`,
        passwordHash,
        fullName,
        mfaSecret: 'sealed-secret-value',
        mfaRecoveryHashes: ['recovery-hash-value'],
        userRoles: { create: { roleId, organizationId } },
      },
    });
    const session = await prisma.userSession.create({
      data: { userId: user.id, device: 'Firefox', expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id, sid: session.id });
    return { id: user.id, email: user.email, auth: { Authorization: `Bearer ${token}` } };
  }

  /** Two colleagues and a manager, whose names contain `mark`. */
  async function company(mark: string) {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: `Company ${mark}`, timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: `Branch ${mark}` } });
    const hire = (who: string) =>
      prisma.employee.create({
        data: {
          organizationId,
          branchId: branch.id,
          employeeNumber: `${who}-${mark}`,
          fullName: `${who} ${mark}`,
          email: `${who}-${mark}@staff.example.test`.toLowerCase(),
          startDate: new Date('2025-01-01'),
        },
      });
    const [person, colleague] = [await hire('Person'), await hire('Colleague')];
    const manager = await account(organizationId, 'hr_manager', `Manager ${mark}`);
    const self = await account(organizationId, 'employee', person.fullName, person);
    const other = await account(organizationId, 'employee', colleague.fullName, colleague);
    return { organizationId, branchId: branch.id, person, colleague, manager, self, other };
  }
  type Company = Awaited<ReturnType<typeof company>>;
  type Side = { employee: { id: string }; user: Account; mark: string };

  /** One row in each table about a person; their texts contain `mark`. */
  async function fill(ours: Company, { employee, user, mark }: Side) {
    const scope = { organizationId: ours.organizationId, branchId: ours.branchId };
    const base = { ...scope, employeeId: employee.id };
    const decided = {
      status: 'approved' as const,
      requestedByUserId: user.id,
      decidedByUserId: ours.manager.id,
      decisionNote: `note ${mark}`,
      decidedAt: new Date(),
    };
    const date = new Date('2026-11-02');
    await prisma.attendanceEvent.create({
      data: {
        ...base,
        type: 'check_in',
        occurredAt: new Date('2026-11-02T08:00:00Z'),
        reason: `event ${mark}`,
        createdByUserId: ours.manager.id,
      },
    });
    await prisma.attendanceSession.create({ data: { ...base, date, status: 'present' } });
    await prisma.attendanceQrScan.create({
      data: { ...base, result: 'expired', clientRequestId: `request-${mark}` },
    });
    await prisma.attendanceAdjustment.create({
      data: { ...base, ...decided, type: 'check_out', occurredAt: date, reason: `fix ${mark}` },
    });
    const leaveType = await prisma.leaveType.create({
      data: { organizationId: ours.organizationId, code: mark.slice(0, 30), name: 'Annual' },
    });
    const balance = { organizationId: ours.organizationId, employeeId: employee.id };
    await prisma.leaveBalance.create({
      data: { ...balance, leaveTypeId: leaveType.id, year: 2026 },
    });
    const leave = await prisma.leaveRequest.create({
      data: {
        ...base,
        ...decided,
        leaveTypeId: leaveType.id,
        startDate: date,
        endDate: date,
        days: 1,
        reason: `leave ${mark}`,
      },
    });
    await prisma.overtimeRequest.create({
      data: { ...base, ...decided, date, minutes: 60, reason: `extra ${mark}` },
    });
    const shift = await prisma.shift.create({
      data: { ...scope, name: `Shift ${mark}`, startMinute: 480, endMinute: 960, effectiveFrom: date },
    });
    await prisma.shiftAssignment.create({
      data: { ...base, shiftId: shift.id, effectiveFrom: date },
    });
    await fillRecords(ours, { employee, user, mark }, leave.id);
  }

  async function fillRecords(ours: Company, { employee, user, mark }: Side, leaveId: string) {
    const { organizationId, branchId, manager } = ours;
    const mine = { organizationId, employeeId: employee.id };
    const snapshot = { name: `Slip ${mark}`, gross: 6_000_000, net: 4_500_000 };
    const slip = { ...mine, snapshot, preparedBy: manager.id };
    const issued = await prisma.payrollSlip.create({ data: { ...slip, month: '2026-10' } });
    await prisma.payrollSlip.update({
      where: { id: issued.id },
      data: { status: 'approved', revision: 2, approvedBy: manager.id, approvedAt: new Date() },
    });
    const hidden = { name: `Draft ${mark}`, gross: 7_777_777, net: 7_777_777 };
    await prisma.payrollSlip.create({ data: { ...slip, snapshot: hidden, month: '2026-11' } });
    await prisma.hrRecord.create({
      data: {
        ...mine,
        kind: 'review',
        title: `hidden-title ${mark}`,
        detail: `hidden-detail ${mark}`,
        notes: `hidden-notes ${mark}`,
        steps: [{ text: `hidden-step ${mark}`, done: false }],
        stage: 'planned',
        start: new Date('2026-06-01'),
      },
    });
    await prisma.notification.create({
      data: {
        organizationId,
        userId: user.id,
        kind: 'leave.approved',
        data: { note: `note ${mark}`, employeeName: `Someone ${mark}` },
      },
    });
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: `token-hash ${mark}`, expiresAt: new Date() },
    });
    await prisma.employeeFileView.create({
      data: { ...mine, userId: manager.id, viewerRole: 'hr_manager', section: 'hr' },
    });
    const camera = await prisma.camera.create({
      data: { organizationId, branchId, name: `Door ${mark}`, zone: 'entrance', source: 'rtsp', encryptedUrl: 'sealed-url' },
    });
    await prisma.cameraAccess.create({
      data: { organizationId, branchId, cameraId: camera.id, userId: user.id, purpose: 'security' },
    });
    const by = { organizationId, actorUserId: manager.id, actorRole: 'hr_manager' };
    await prisma.auditLog.createMany({
      data: [
        {
          ...by,
          action: 'employee.status.changed',
          entityType: 'employee',
          entityId: employee.id,
          reason: `hidden-reason ${mark}`,
          after: { status: 'active' },
        },
        {
          ...by,
          action: 'leave.approved',
          entityType: 'leave_request',
          entityId: leaveId,
          reason: `leave ${mark}`,
          after: { status: 'approved', note: `note ${mark}` },
        },
      ],
    });
  }

  /** Two filled colleagues who exchange shifts, and the copy of the first. */
  async function scenario() {
    const mark = `m${randomBytes(6).toString('hex')}`;
    const ours = await company(mark);
    const [mine, theirs] = [`${mark}mine`, `${mark}theirs`];
    await fill(ours, { employee: ours.person, user: ours.self, mark: mine });
    await fill(ours, { employee: ours.colleague, user: ours.other, mark: theirs });
    const period = { fromDate: new Date('2027-01-04'), toDate: new Date('2027-01-05') };
    const swap = { organizationId: ours.organizationId, branchId: ours.branchId, ...period };
    const [a, b] = [ours.person.id, ours.colleague.id];
    await prisma.shiftSwap.create({
      data: { ...swap, requesterId: a, colleagueId: b, reason: `swap ${mine}` },
    });
    const absence = { organizationId: ours.organizationId, reason: 'sick' as const, userId: ours.other.id };
    await prisma.absenceNote.createMany({
      data: [
        { ...absence, employeeId: a, date: new Date('2026-11-03'), note: `absence ${mine}` },
        { ...absence, employeeId: b, date: new Date('2026-11-03'), note: `absence ${theirs}` },
      ],
    });
    const received = await prisma.shiftSwap.create({
      data: { ...swap, requesterId: b, colleagueId: a, reason: `swap ${theirs}` },
    });
    await prisma.auditLog.create({
      data: {
        organizationId: ours.organizationId,
        actorUserId: ours.other.id,
        actorRole: 'employee',
        action: 'swap.requested',
        entityType: 'shift_swap',
        entityId: received.id,
        reason: `swap ${theirs}`,
        after: { requesterId: b, colleagueId: a, from: '2027-01-04' },
      },
    });
    return { ours, mine, theirs };
  }

  it('contains each part, with receipts, versions and roles instead of names', async () => {
    const { ours, mine } = await scenario();
    const response = await ask(ours.self.auth, { password: PASSWORD, locale: 'en' }).expect(200);
    expect(response.headers['cache-control']).toContain('no-store');
    const copy = response.body as MyDataDocument;
    expect(copy).toMatchObject({ format: 'nawba-my-data', version: 1, complete: true });
    expect(Object.keys(copy.parts)).toEqual([...MY_DATA_PARTS]);
    const totals = Object.fromEntries(MY_DATA_PARTS.map((name) => [name, copy.parts[name].total]));
    expect(totals).toEqual({
      ...Object.fromEntries(MY_DATA_PARTS.map((name) => [name, 1])),
      shiftSwaps: 2,
      payslips: 2,
      filesOpenedByMe: 0,
      activity: 4,
    });
    const { attendanceEvents, payslips, leaveRequests, hrRecords, account: own } = copy.parts;
    const [event] = attendanceEvents.items;
    expect(event).toMatchObject({
      occurredAt: '2026-11-02T08:00:00.000Z',
      recordedBy: 'hr_manager',
      reason: `event ${mine}`,
    });
    const receipt = event.proof?.receipt;
    expect(receipt && app.get(LedgerSigner, { strict: false }).verifyReceipt(receipt)).toBe(true);
    expect(payslips.items.map(({ month, versions, withheld }) => [month, versions.length, withheld])).toEqual([
      ['2026-11', 0, ['versions']],
      ['2026-10', 2, []],
    ]);
    expect(leaveRequests.items[0]).toMatchObject({
      from: '2026-11-02',
      requestedBy: 'self',
      decidedBy: 'hr_manager',
      decisionNote: `note ${mine}`,
    });
    expect(hrRecords.items[0]).toMatchObject({
      kind: 'review',
      stage: 'planned',
      withheld: ['title', 'detail', 'notes', 'steps'],
    });
    expect(own.items[0]).toMatchObject({ email: ours.self.email, roles: ['employee'], failedSignIns: 0 });
  });

  it('holds no secret, no hidden text and nothing about anyone else', async () => {
    const { ours, mine, theirs } = await scenario();
    const abroad = await scenario();
    const { text, body } = await ask(ours.self.auth).expect(200);
    const used = new Set(keysOf(body));
    expect(FORBIDDEN_KEYS.filter((key) => used.has(key))).toEqual([]);
    const session = await prisma.userSession.findFirstOrThrow({ where: { userId: ours.self.id } });
    const secrets = [
      passwordHash,
      PASSWORD,
      'sealed-secret-value',
      'recovery-hash-value',
      'token-hash',
      'sealed-url',
      'request-',
      session.id,
      process.env.JWT_SECRET ?? 'missing',
    ];
    const hidden = ['hidden-title', 'hidden-detail', 'hidden-notes', 'hidden-step', 'hidden-reason', '7777777'];
    const others = [
      theirs,
      ours.colleague.fullName,
      ours.colleague.email ?? 'missing',
      ours.colleague.id,
      ours.other.email,
      ours.other.id,
      ours.manager.email,
      'Manager ',
      'Someone ',
      abroad.mine,
      abroad.theirs,
      abroad.ours.organizationId,
      abroad.ours.person.fullName,
    ];
    expect([...secrets, ...hidden, ...others].filter((value) => text.includes(value))).toEqual([]);
    expect(text).toContain(mine);
  });

  it('gives each person their own copy, whatever the request says', async () => {
    const { ours, mine, theirs } = await scenario();
    const reply = await ask(ours.other.auth).expect(200);
    expect(reply.text).toContain(theirs);
    expect(reply.text).not.toContain(mine);
    const named = { password: PASSWORD, employeeId: ours.person.id };
    await ask(ours.other.auth, named).expect(400);
    await request(app.getHttpServer())
      .post(`/api/my-data/export?employeeId=${ours.person.id}`)
      .set(ours.other.auth)
      .send({ password: PASSWORD })
      .expect(200)
      .expect(({ text }) => expect(text).not.toContain(mine));
    await ask(ours.manager.auth).expect(403);
    await request(app.getHttpServer())
      .post('/api/my-data/export')
      .send({ password: PASSWORD })
      .expect(401);
  });

  it('lists what a manager did for others without saying for whom', async () => {
    const { ours } = await scenario();
    const { person, organizationId } = ours;
    const lead = await prisma.employee.create({
      data: {
        organizationId,
        branchId: ours.branchId,
        employeeNumber: 'lead',
        fullName: 'Lead',
        startDate: new Date('2025-01-01'),
      },
    });
    await prisma.user.update({ where: { id: ours.manager.id }, data: { employeeId: lead.id } });
    const { body, text } = await ask(ours.manager.auth).expect(200);
    const { activity, attendanceEvents, filesOpenedByMe } = (body as MyDataDocument).parts;
    expect(activity.items).toContainEqual(
      expect.objectContaining({ action: 'leave.approved', aboutMe: false, by: 'self', after: null }),
    );
    expect(filesOpenedByMe.total).toBe(2);
    expect(attendanceEvents.total).toBe(0);
    for (const value of [person.id, person.fullName, ours.colleague.id, 'hidden-reason'])
      expect(text).not.toContain(value);
  });

  it('writes one audit entry per copy, and none for a refusal', async () => {
    const { self, organizationId } = await company(`m${randomBytes(6).toString('hex')}`);
    const where = { organizationId, action: 'my_data.exported' };
    await ask(self.auth, { password: 'wrong-password' }).expect(400);
    expect(await prisma.auditLog.count({ where })).toBe(0);
    await ask(self.auth).expect(200);
    const rows = await prisma.auditLog.findMany({ where });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorUserId: self.id,
      actorRole: 'employee',
      entityType: 'user',
      entityId: self.id,
      before: null,
      after: null,
    });
  });

  it('sends nothing when the audit entry cannot be written', async () => {
    const { self, person } = await company(`m${randomBytes(6).toString('hex')}`);
    await prisma.$executeRawUnsafe(`ALTER TABLE audit_logs
      ADD CONSTRAINT my_data_test CHECK (action <> 'my_data.exported') NOT VALID`);
    try {
      const { text } = await ask(self.auth).expect(500);
      expect(text).not.toContain(person.fullName);
    } finally {
      await prisma.$executeRaw`ALTER TABLE audit_logs DROP CONSTRAINT my_data_test`;
    }
  });

  it('counts wrong passwords, even sent together, and locks the account', async () => {
    const { self } = await company(`m${randomBytes(6).toString('hex')}`);
    const state = () =>
      prisma.user.findUniqueOrThrow({
        where: { id: self.id },
        select: { failedLoginAttempts: true, lockedUntil: true },
      });
    await ask(self.auth, { password: 'wrong-password' }).expect(400);
    expect(await state()).toEqual({ failedLoginAttempts: 1, lockedUntil: null });
    await ask(self.auth).expect(200);
    expect((await state()).failedLoginAttempts).toBe(1);
    const replies = await Promise.all(
      Array.from({ length: 8 }, () => ask(self.auth, { password: 'wrong-password' })),
    );
    expect(replies.filter(({ status }) => status === 400)).toHaveLength(4);
    expect(replies.filter(({ status }) => status === 429)).toHaveLength(4);
    expect((await state()).lockedUntil).not.toBeNull();
    // While the account is locked, the right password is refused too.
    await ask(self.auth).expect(429);
  });

  it('keeps every row of a long history', async () => {
    const { self, person, organizationId, branchId } = await company(
      `m${randomBytes(6).toString('hex')}`,
    );
    const start = Date.parse('2024-01-01T08:00:00Z');
    await prisma.attendanceEvent.createMany({
      data: Array.from({ length: 1201 }, (_, index) => ({
        organizationId,
        branchId,
        employeeId: person.id,
        type: index % 2 ? ('check_out' as const) : ('check_in' as const),
        occurredAt: new Date(start + index * 3_600_000),
      })),
    });
    const { body } = await ask(self.auth).expect(200);
    const { attendanceEvents } = (body as MyDataDocument).parts;
    expect(attendanceEvents).toMatchObject({ total: 1201, included: 1201, complete: true });
    expect(new Set(attendanceEvents.items.map(({ id }) => id)).size).toBe(1201);
    expect(attendanceEvents.items.every(({ proof }) => proof?.receipt)).toBe(true);
  }, 60_000);
});
