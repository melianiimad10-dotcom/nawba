import { removeFixtures } from './my-data.fixture';
import { fill } from './my-data.fixture';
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
const mfaMarker = randomUUID();
const PASSWORD = randomBytes(12).toString('hex');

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
    try {
      await removeFixtures(prisma, organizationIds);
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
      (await prisma.role.findFirst({ where: key })) ?? (await prisma.role.create({ data: key }));
    const user = await prisma.user.create({
      data: {
        organizationId,
        branchId: employee?.branchId,
        employeeId: employee?.id,
        email: `copy-${randomUUID()}@example.test`,
        passwordHash,
        fullName,
        mfaSecret: mfaMarker,
        mfaRecoveryHashes: ['recovery-hash-value'],
        userRoles: { create: { roleId, organizationId } },
      },
    });
    const session = await prisma.userSession.create({
      data: { userId: user.id, device: 'Firefox', expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id, sid: session.id });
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

  /** Two filled colleagues who exchange shifts, and the copy of the first. */
  async function scenario() {
    const mark = `m${randomBytes(6).toString('hex')}`;
    const ours = await company(mark);
    const [mine, theirs] = [`${mark}mine`, `${mark}theirs`];
    await fill(prisma, ours, { employee: ours.person, user: ours.self, mark: mine });
    await fill(prisma, ours, { employee: ours.colleague, user: ours.other, mark: theirs });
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
    expect(payslips.items.map(({ month, versions, withheld }) => [month, versions.length, withheld])).toEqual(
      [
        ['2026-11', 0, ['versions']],
        ['2026-10', 2, []],
      ],
    );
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
      mfaMarker,
      'recovery-hash-value',
      'token-hash',
      'sealed-url',
      'request-',
      session.id,
      process.env.JWT_SECRET ?? 'missing',
    ];
    const hidden = [
      'hidden-title',
      'hidden-detail',
      'hidden-notes',
      'hidden-step',
      'hidden-reason',
      '7777777',
    ];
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
    await request(app.getHttpServer()).post('/api/my-data/export').send({ password: PASSWORD }).expect(401);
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
    await ask(self.auth, { password: randomUUID() }).expect(400);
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
    await ask(self.auth, { password: randomUUID() }).expect(400);
    expect(await state()).toEqual({ failedLoginAttempts: 1, lockedUntil: null });
    await ask(self.auth).expect(200);
    expect((await state()).failedLoginAttempts).toBe(1);
    const replies = await Promise.all(
      Array.from({ length: 8 }, () => ask(self.auth, { password: randomUUID() })),
    );
    expect(replies.filter(({ status }) => status === 400)).toHaveLength(4);
    expect(replies.filter(({ status }) => status === 429)).toHaveLength(4);
    expect((await state()).lockedUntil).not.toBeNull();
    // While the account is locked, the right password is refused too.
    await ask(self.auth).expect(429);
  });

  it('keeps every row of a long history', async () => {
    const { self, person, organizationId, branchId } = await company(`m${randomBytes(6).toString('hex')}`);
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
