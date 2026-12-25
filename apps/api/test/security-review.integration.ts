import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PASSWORD = randomBytes(12).toString('hex');
const PROTECTED_TABLES = ['audit_logs', 'attendance_ledger', 'attendance_events'];

/** One test per problem found by the review of 24 December 2026. */
describe('Security review against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let organizationId: string;
  let branchId: string;
  const roles = new Map<string, string>();

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    process.env.LOGIN_RATE_LIMIT_MAX = '60';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
    organizationId = (await prisma.organization.create({ data: { name: 'Review' } })).id;
    branchId = (await prisma.branch.create({ data: { organizationId, name: 'One' } })).id;
    for (const name of ['company_admin', 'branch_manager', 'hr_manager', 'employee']) {
      roles.set(name, (await prisma.role.create({ data: { organizationId, name } })).id);
    }
  }, 60_000);

  afterAll(async () => {
    const where = { organizationId };
    try {
      await prisma.$transaction(async (tx) => {
        for (const table of PROTECTED_TABLES) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        }
        await tx.auditLog.deleteMany({ where });
        await tx.attendanceLedger.deleteMany({ where });
        await tx.attendanceEvent.deleteMany({ where });
        for (const table of PROTECTED_TABLES) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
        }
      });
      await prisma.notification.deleteMany({ where });
      await prisma.attendanceSession.deleteMany({ where });
      await prisma.attendanceAdjustment.deleteMany({ where });
      await prisma.overtimeRequest.deleteMany({ where });
      await prisma.user.deleteMany({ where });
      await prisma.role.deleteMany({ where });
      await prisma.employee.deleteMany({ where });
      await prisma.branch.deleteMany({ where });
      await prisma.organization.delete({ where: { id: organizationId } });
    } finally {
      await app?.close();
    }
  }, 60_000);

  let address = 0;
  const http = () => request(app.getHttpServer());
  const login = (email: string, password = PASSWORD) =>
    http().post('/api/auth/login').send({ email, password });
  const employee = async () =>
    (
      await prisma.employee.create({
        data: {
          organizationId,
          branchId,
          employeeNumber: String((address += 1)),
          fullName: 'Review',
          startDate: new Date('2025-01-01'),
        },
      })
    ).id;
  const account = async (role: string, employeeId?: string, cost = 4) => {
    const email = `review-${randomUUID()}@example.test`;
    const user = await prisma.user.create({
      data: {
        organizationId,
        branchId,
        employeeId,
        email,
        passwordHash: await hash(PASSWORD, cost),
        fullName: role,
        userRoles: { create: { roleId: roles.get(role) as string, organizationId } },
      },
    });
    return { id: user.id, email };
  };
  const signIn = async (email: string) => ({
    Authorization: `Bearer ${(await login(email).expect(201)).body.accessToken}`,
  });
  const requester = async (employeeId: string) => (await account('employee', employeeId)).id;

  it('lets only one of two opposite decisions through', async () => {
    const employeeId = await employee();
    const requestedByUserId = await requester(employeeId);
    const [admin, hr] = [
      await signIn((await account('company_admin')).email),
      await signIn((await account('hr_manager')).email),
    ];
    const common = { organizationId, branchId, employeeId, reason: 'Review', requestedByUserId };
    for (let day = 1; day <= 4; day += 1) {
      const occurredAt = new Date(Date.UTC(2026, 10, day, 8));
      const correction = await prisma.attendanceAdjustment.create({
        data: { ...common, type: 'check_in', occurredAt },
      });
      const overtime = await prisma.overtimeRequest.create({
        data: { ...common, date: new Date(Date.UTC(2026, 10, day)), minutes: 60 },
      });
      for (const [path, id] of [
        ['attendance/corrections', correction.id],
        ['overtime/requests', overtime.id],
      ]) {
        const decide = (headers: Record<string, string>, decision: string) =>
          http().post(`/api/${path}/${id}/decision`).set(headers).send({ decision });
        const answers = await Promise.all([decide(admin, 'approved'), decide(hr, 'rejected')]);
        expect(answers.map(({ status }) => status).sort()).toEqual([201, 400]);
      }
      const { status } = await prisma.attendanceAdjustment.findUniqueOrThrow({
        where: { id: correction.id },
      });
      expect(await prisma.attendanceEvent.count({ where: { employeeId, occurredAt } })).toBe(
        status === 'approved' ? 1 : 0,
      );
      expect(await prisma.auditLog.count({ where: { entityId: overtime.id } })).toBe(1);
    }
  });

  it('refuses a manager who decides on their own overtime', async () => {
    const employeeId = await employee();
    const manager = await account('branch_manager', employeeId);
    const overtime = await prisma.overtimeRequest.create({
      data: {
        organizationId,
        branchId,
        employeeId,
        date: new Date('2026-11-20'),
        minutes: 240,
        reason: 'Review',
        requestedByUserId: manager.id,
      },
    });
    await http()
      .post(`/api/overtime/requests/${overtime.id}/decision`)
      .set(await signIn(manager.email))
      .send({ decision: 'approved' })
      .expect(403);
  });

  it('seals a typed punch as manual, and never in advance', async () => {
    const employeeId = await employee();
    const headers = await signIn((await account('branch_manager')).email);
    const punch = (more: object) =>
      http()
        .post('/api/attendance/events')
        .set(headers)
        .send({ employeeId, type: 'check_in', ...more });
    const { body } = await punch({
      source: 'qr',
      deviceId: 'badge',
      occurredAt: '2026-12-01T08:00:00.000Z',
    }).expect(201);
    expect(body.event.source).toBe('manual');
    const later = new Date(Date.now() + 3_600_000).toISOString();
    await punch({ occurredAt: later }).expect(400);
  });

  it('allows five guesses, even sent together', async () => {
    const { id, email } = await account('employee', undefined, 10);
    const tries = await Promise.all(
      Array.from({ length: 20 }, (_, index) => login(email, `wrong-password-${index}`)),
    );
    expect(new Set(tries.map(({ status }) => status))).toEqual(new Set([401]));
    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.failedLoginAttempts).toBe(5);
    expect(row.lockedUntil).not.toBeNull();
    await login(email).expect(401);
    // The lock ends by itself, with all attempts back.
    await prisma.user.update({ where: { id }, data: { lockedUntil: new Date(Date.now() - 1) } });
    await login(email, 'wrong-password').expect(401);
    await login(email).expect(201);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id } })).failedLoginAttempts,
    ).toBe(0);
  });

  it('counts wrong current passwords and closes older reset links', async () => {
    const admin = await signIn((await account('company_admin')).email);
    const person = await account('employee');
    const headers = await signIn(person.email);
    const { token } = (
      await http().post(`/api/users/${person.id}/password-reset`).set(admin).expect(201)
    ).body;
    const change = (currentPassword: string, newPassword: string) =>
      http().post('/api/auth/change-password').set(headers).send({ currentPassword, newPassword });
    const chosen = randomBytes(12).toString('hex');
    await change('wrong-password', chosen).expect(400);
    await change(PASSWORD, chosen).expect(201);
    await http()
      .post('/api/auth/password-reset/confirm')
      .send({ token, newPassword: randomBytes(12).toString('hex') })
      .expect(400);
    await login(person.email, chosen).expect(201);
    const actions = await prisma.auditLog.findMany({
      where: { entityId: person.id },
      select: { action: true },
    });
    expect(actions.map(({ action }) => action).sort()).toEqual([
      'account.password_changed',
      'account.password_reset_issued',
    ]);
    expect(await prisma.notification.count({ where: { userId: person.id } })).toBe(1);

    const other = await account('employee');
    const signedIn = await signIn(other.email);
    for (let guess = 0; guess < 5; guess += 1) {
      await http()
        .post('/api/auth/change-password')
        .set(signedIn)
        .send({ currentPassword: `wrong-password-${guess}`, newPassword: chosen })
        .expect(400);
    }
    await http()
      .post('/api/auth/change-password')
      .set(signedIn)
      .send({ currentPassword: PASSWORD, newPassword: chosen })
      .expect(400);
  });

  it('does not let a signed-in person use up the sign-in limit', async () => {
    const headers = await signIn((await account('employee')).email);
    const setups = Array.from({ length: 65 }, () =>
      http()
        .post('/api/auth/security/mfa/setup')
        .set(headers)
        .send({ password: 'wrong-password' }),
    );
    const statuses = (await Promise.all(setups)).map(({ status }) => status);
    expect(statuses).toContain(429);
    await login((await account('employee')).email).expect(201);
  });

  it('refuses a day that does not exist', async () => {
    const headers = await signIn((await account('company_admin')).email);
    await http()
      .post('/api/shifts/rota/preview')
      .set(headers)
      .send({
        branchId,
        from: '2027-02-45',
        weeks: 1,
        needs: [{ shiftId: randomUUID(), staff: 1 }],
      })
      .expect(400);
  });
});
