import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { Prisma } from '@prisma/client';
import {
  addRotaDays,
  PUNCH_DEVICE_HEADER,
  type AlertDto,
  type AlertsDto,
  type MyAlertDto,
  type QrCodeDto,
} from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PROTECTED = ['audit_logs', 'attendance_events', 'attendance_ledger'];
const newMark = () => randomBytes(32).toString('base64url');
const NOTE = 'Verified with the team';
const TIME_ZONE = 'Africa/Algiers';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const recent = { from: addRotaDays(today, -1), to: today };
/** A past month, for the records written directly. */
const past = { from: '2026-03-01', to: '2026-03-31' };
type Headers = { Authorization: string };

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Alerts against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const organizationIds: string[] = [];

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
  }, 60_000);

  /** Registers refuse deletions: the transaction restores their protection. */
  const unprotected = (work: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
    prisma.$transaction(
      async (tx) => {
        for (const table of PROTECTED) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        }
        await work(tx);
        for (const table of PROTECTED) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
        }
      },
      { timeout: 60_000 },
    );

  afterAll(async () => {
    const where = { organizationId: { in: organizationIds } };
    try {
      await unprotected(async (tx) => {
        await tx.auditLog.deleteMany({ where });
        await tx.alertReview.deleteMany({ where });
        await tx.punchDevice.deleteMany({ where });
        await tx.attendanceQrScan.deleteMany({ where });
        await tx.attendanceQrToken.deleteMany({ where });
        await tx.attendanceQrCode.deleteMany({ where });
        await tx.attendanceSession.deleteMany({ where });
        await tx.attendanceLedger.deleteMany({ where });
        await tx.attendanceEvent.deleteMany({ where });
        await tx.shiftAssignment.deleteMany({ where });
        await tx.shift.deleteMany({ where });
        await tx.user.deleteMany({ where });
        await tx.role.deleteMany({ where });
        await tx.employee.deleteMany({ where });
        await tx.branchNfc.deleteMany({ where: { branch: where } });
        await tx.branch.deleteMany({ where });
        await tx.organization.deleteMany({ where: { id: { in: organizationIds } } });
      });
    } finally {
      await app?.close();
    }
  }, 90_000);

  const http = () => request(app.getHttpServer());

  /** Two branches 350 km apart, four people in the first, one in the second. */
  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Alert test', timezone: TIME_ZONE },
    });
    organizationIds.push(organizationId);
    const place = (name: string, latitude: number, longitude: number) =>
      prisma.branch.create({ data: { organizationId, name, latitude, longitude } });
    const branch = await place('Algiers', 36.7538, 3.0588);
    const other = await place('Oran', 35.6971, -0.6308);
    const roles = new Map<string, string>();
    const account = async (
      role: string,
      fullName: string,
      link: { branchId?: string; employeeId?: string } = {},
    ) => {
      const roleId =
        roles.get(role) ??
        (await prisma.role.create({ data: { organizationId, name: role } })).id;
      roles.set(role, roleId);
      const { id } = await prisma.user.create({
        data: {
          organizationId,
          ...link,
          email: `alert-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName,
          userRoles: { create: { roleId, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: id });
      return { userId: id, headers: { Authorization: `Bearer ${token}` } as Headers };
    };
    const allDay = async (branchId: string) =>
      prisma.shift.create({
        data: {
          organizationId,
          branchId,
          name: 'All day',
          startMinute: 0,
          endMinute: 1439,
          workingDays: [1, 2, 3, 4, 5, 6, 7],
          effectiveFrom: new Date('2026-01-01'),
        },
      });
    const shifts = { [branch.id]: await allDay(branch.id), [other.id]: await allDay(other.id) };
    const person = async (fullName: string, role = 'employee', branchId = branch.id) => {
      const employee = await prisma.employee.create({
        data: {
          organizationId,
          branchId,
          fullName,
          employeeNumber: fullName,
          startDate: new Date('2026-01-01'),
        },
      });
      await prisma.shiftAssignment.create({
        data: {
          organizationId,
          branchId,
          employeeId: employee.id,
          shiftId: shifts[branchId].id,
          effectiveFrom: new Date('2026-01-01'),
        },
      });
      const link = { branchId, employeeId: employee.id };
      return { employeeId: employee.id, ...(await account(role, fullName, link)) };
    };
    return {
      organizationId,
      branchId: branch.id,
      otherId: other.id,
      amina: await person('Amina'),
      bilal: await person('Bilal'),
      carim: await person('Carim'),
      chief: await person('Chief', 'branch_manager'),
      dalia: await person('Dalia', 'employee', other.id),
      elsewhere: await account('branch_manager', 'Elsewhere', { branchId: other.id }),
      hr: await account('hr_manager', 'Human Resources'),
      accountant: await account('accountant', 'Accountant'),
    };
  }
  type Company = Awaited<ReturnType<typeof company>>;

  const punch = (who: { headers: Headers }, mark?: string, more: object = {}) =>
    http()
      .post('/api/me/attendance/events')
      .set({ ...who.headers, ...(mark ? { [PUNCH_DEVICE_HEADER]: mark } : {}) })
      .send({ type: 'check_in', ...more });
  const list = async (who: { headers: Headers }, query: object = recent) => {
    const response = await http().get('/api/alerts').query(query).set(who.headers).expect(200);
    return response.body as AlertsDto<AlertDto>;
  };
  const mine = async (who: { headers: Headers }, query: object = recent) => {
    const response = await http().get('/api/alerts/mine').query(query).set(who.headers).expect(200);
    return response.body as AlertsDto<MyAlertDto>;
  };
  const review = (who: { headers: Headers }, key: string, period: object = recent) =>
    http()
      .post('/api/alerts/review')
      .set(who.headers)
      .send({ ...period, key, verdict: 'explained', note: NOTE });

  /** Three people punch from one phone, by the ordinary route. */
  async function sharedPhone(ours: Company) {
    const mark = newMark();
    for (const who of [ours.amina, ours.bilal, ours.carim]) {
      await punch(who, mark).expect(201);
    }
    const [alert, ...others] = (await list(ours.hr)).alerts;
    expect(others).toEqual([]);
    return { mark, alert };
  }

  describe('recording the device', () => {
    it('keeps one digest for three routes, never the mark', async () => {
      const ours = await company();
      const mark = newMark();
      const header = { [PUNCH_DEVICE_HEADER]: mark };
      await punch(ours.amina, mark).expect(201);

      const code = await http()
        .post(`/api/qr-codes/${ours.branchId}/refresh`)
        .set(ours.hr.headers)
        .expect(201);
      const { token } = code.body as QrCodeDto;
      const scan = await http()
        .post('/api/attendance/qr/scan')
        .set({ ...ours.bilal.headers, ...header })
        .send({ token })
        .expect(201);
      expect(scan.body.result).toBe('success');

      const digest = randomBytes(32).toString('hex');
      await prisma.branchNfc.create({ data: { branchId: ours.branchId, digest } });
      const tap = await http()
        .post('/api/attendance/nfc/scan')
        .set({ ...ours.carim.headers, ...header })
        .send({ digest, requestId: randomUUID() })
        .expect(201);
      expect(tap.body.result).toBe('success');

      const { organizationId } = ours;
      const stored = await prisma.punchDevice.findMany({
        where: { organizationId },
        include: { event: { select: { source: true, employeeId: true } } },
      });
      expect(stored.map(({ event }) => event.source).sort()).toEqual(['qr', 'rfid', 'web']);
      expect(stored.every((row) => row.employeeId === row.event.employeeId)).toBe(true);
      expect(new Set(stored.map(({ deviceMark }) => deviceMark)).size).toBe(1);
      expect(JSON.stringify(stored)).not.toContain(mark);
      expect((await list(ours.hr)).alerts).toMatchObject([
        { rule: 'device_burst', facts: { people: 3 }, people: ['Amina', 'Bilal', 'Carim'] },
      ]);
    });

    it('accepts punches without a mark, with a bad one, late or sent twice', async () => {
      const ours = await company();
      const { organizationId } = ours;
      await punch(ours.amina).expect(201);
      await punch(ours.bilal, 'not a mark').expect(201);
      expect(await prisma.punchDevice.count({ where: { organizationId } })).toBe(0);

      const { userId, employeeId } = ours.carim;
      const queued = {
        occurredAt: new Date(Date.now() - 60_000).toISOString(),
        expectedOwner: { userId, employeeId, organizationId },
      };
      const mark = newMark();
      const first = await punch(ours.carim, mark, queued).expect(201);
      const again = await punch(ours.carim, mark, queued).expect(201);
      expect(again.body.event.id).toBe(first.body.event.id);
      const rows = await prisma.punchDevice.findMany({ where: { organizationId } });
      expect(rows.map(({ eventId }) => eventId)).toEqual([first.body.event.id]);
    });

    it('does not mark what a manager types for somebody', async () => {
      const ours = await company();
      await http()
        .post('/api/attendance/events')
        .set({ ...ours.hr.headers, [PUNCH_DEVICE_HEADER]: newMark() })
        .send({ employeeId: ours.amina.employeeId, type: 'check_in' })
        .expect(201);
      const { organizationId } = ours;
      expect(await prisma.punchDevice.count({ where: { organizationId } })).toBe(0);
    });
  });

  describe('rights', () => {
    it('keeps each reader to their organization and branch', async () => {
      const ours = await company();
      const theirs = await company();
      const { alert } = await sharedPhone(ours);
      expect((await list(ours.chief)).alerts.map(({ key }) => key)).toEqual([alert.key]);
      expect((await list(ours.elsewhere)).alerts).toEqual([]);
      expect((await list(theirs.hr)).alerts).toEqual([]);
      expect((await list(ours.hr, { ...recent, branchId: ours.otherId })).alerts).toEqual([]);

      const refused = (who: { headers: Headers }, query: object = recent) =>
        http().get('/api/alerts').query(query).set(who.headers).expect(403);
      await refused(ours.amina);
      await refused(ours.accountant);
      await refused(ours.elsewhere, { ...recent, branchId: ours.branchId });
      await refused(ours.hr, { ...recent, branchId: theirs.branchId });
      await http().get('/api/alerts').query(recent).expect(401);

      await review(ours.amina, alert.key).expect(403);
      await review(ours.elsewhere, alert.key).expect(404);
      await review(theirs.hr, alert.key).expect(404);
    });

    it('leaves an alert over two branches to the organization', async () => {
      const ours = await company();
      const mark = newMark();
      for (const who of [ours.amina, ours.bilal, ours.dalia]) await punch(who, mark).expect(201);
      const [alert] = (await list(ours.hr)).alerts;
      expect(alert.people).toEqual(['Amina', 'Bilal', 'Dalia']);
      expect((await list(ours.chief)).alerts).toEqual([]);
      await review(ours.chief, alert.key).expect(404);
    });

    it('refuses a conclusion about oneself or about punches one typed', async () => {
      const ours = await company();
      const mark = newMark();
      for (const who of [ours.amina, ours.bilal, ours.chief]) await punch(who, mark).expect(201);
      const [about] = (await list(ours.chief)).alerts;
      expect(about.blocked).toBe('about_you');
      await review(ours.chief, about.key).expect(403);

      const { organizationId, branchId, amina, chief, hr } = ours;
      await prisma.attendanceEvent.createMany({
        data: ['02', '03', '04', '05', '06'].map((day) => ({
          organizationId,
          branchId,
          employeeId: amina.employeeId,
          type: 'check_in' as const,
          source: 'manual' as const,
          occurredAt: new Date(`2026-03-${day}T08:00:00Z`),
          createdByUserId: chief.userId,
        })),
      });
      const [typed] = (await list(chief, past)).alerts;
      expect(typed).toMatchObject({ rule: 'typed_many', blocked: 'typed_by_you' });
      expect(typed.records[0].typedByName).toBe('Chief');
      await review(chief, typed.key, past).expect(403);
      await review(hr, typed.key, past).expect(201);
      const [seen] = (await mine(amina, past)).alerts;
      expect(JSON.stringify(seen)).not.toContain('Chief');
    });

    it('refuses more than 31 days, a date that does not exist, and an empty note', async () => {
      const { hr } = await company();
      const get = (query: object) =>
        http().get('/api/alerts').query(query).set(hr.headers).expect(400);
      await get({ from: '2026-01-01', to: '2026-02-01' });
      await get({ from: '2026-02-31', to: '2026-03-01' });
      await http()
        .post('/api/alerts/review')
        .set(hr.headers)
        .send({ ...recent, key: 'a'.repeat(64), verdict: 'confirmed', note: '   ' })
        .expect(400);
    });
  });

  it('shows the person concerned the question and the conclusion, without a name', async () => {
    const ours = await company();
    const { alert, mark } = await sharedPhone(ours);
    await review(ours.hr, alert.key).expect(201);
    const { alerts } = await mine(ours.amina);
    expect(alerts).toMatchObject([
      { key: alert.key, others: 2, recordCount: 1, review: { verdict: 'explained', note: NOTE } },
    ]);
    const text = JSON.stringify(alerts);
    for (const secret of [
      'Bilal',
      'Carim',
      'Human Resources',
      mark,
      ours.bilal.employeeId,
      ours.carim.employeeId,
      ours.hr.userId,
    ]) {
      expect(text).not.toContain(secret);
    }
    const { deviceMark } = await prisma.punchDevice.findFirstOrThrow({
      where: { organizationId: ours.organizationId },
    });
    expect(text).not.toContain(deviceMark);
    expect((await mine(ours.dalia)).alerts).toEqual([]);
    await http().get('/api/alerts/mine').query(recent).set(ours.hr.headers).expect(403);
  });

  it('accepts one conclusion of eight sent together, and keeps it', async () => {
    const ours = await company();
    const { alert } = await sharedPhone(ours);
    const eventsBefore = await prisma.attendanceEvent.count();
    const sent = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        review(index % 2 ? ours.hr : ours.chief, alert.key),
      ),
    );
    expect(sent.map(({ status }) => status).sort()).toEqual([201, ...Array(7).fill(409)]);
    const { organizationId } = ours;
    expect(await prisma.alertReview.count({ where: { organizationId } })).toBe(1);
    const audit = await prisma.auditLog.findMany({
      where: { organizationId, action: 'alert.reviewed' },
    });
    expect(audit).toMatchObject([{ entityType: 'alert', branchId: ours.branchId, reason: NOTE }]);
    // Computed again, over another period: same alert, same conclusion.
    const [again] = (await list(ours.hr, { from: addRotaDays(today, -20), to: today })).alerts;
    expect(again).toMatchObject({ key: alert.key, review: { note: NOTE, newRecords: 0 } });
    expect(await prisma.attendanceEvent.count()).toBe(eventsBefore);
  });

  it('reads a busy month with a fixed number of queries', async () => {
    const ours = await company();
    const { organizationId, branchId, hr, amina } = ours;
    const team = Array.from({ length: 300 }, (_, index) => ({
      id: randomUUID(),
      organizationId,
      branchId,
      employeeNumber: `T${index}`,
      fullName: `Team ${index}`,
      startDate: new Date('2025-01-01'),
    }));
    await prisma.employee.createMany({ data: team });
    // 300 people, 2 punches a day: March, and five older months never read.
    const months = ['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-03'];
    const events = months.flatMap((month) =>
      Array.from({ length: 28 }, (_, day) =>
        team.flatMap(({ id }, index) =>
          (['check_in', 'check_out'] as const).map((type) => ({
            organizationId,
            branchId,
            employeeId: id,
            type,
            source: 'qr' as const,
            occurredAt: new Date(
              Date.parse(`${month}-01T${type === 'check_in' ? '07' : '15'}:00:00Z`) +
                day * 86_400_000 +
                ((index * 7 + day * 13) % 50) * 60_000,
            ),
          })),
        ),
      ).flat(),
    );
    await unprotected(async (tx) => {
      for (let start = 0; start < events.length; start += 5_000) {
        await tx.attendanceEvent.createMany({ data: events.slice(start, start + 5_000) });
      }
    });
    await prisma.$executeRawUnsafe('ANALYZE attendance_events');
    const raw = jest.spyOn(prisma, '$queryRaw');
    const started = performance.now();
    const { alerts, total } = await list(hr, past);
    const elapsed = Math.round(performance.now() - started);
    expect(raw).toHaveBeenCalledTimes(2);
    raw.mockRestore();
    expect({ alerts, total }).toEqual({ alerts: [], total: 0 });
    const own = performance.now();
    await mine(amina, past);
    process.stdout.write(
      `Alerts: ${events.length} events stored, ${events.length / months.length} in the month, ` +
        `${elapsed} ms for a manager, ${Math.round(performance.now() - own)} ms for one person.\n`,
    );
    expect(elapsed).toBeLessThan(5_000);
  }, 120_000);
});
