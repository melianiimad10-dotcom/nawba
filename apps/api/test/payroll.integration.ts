import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  verifySnapshot,
  type PayrollMonthView,
  type PayrollRevisionView,
  type PayslipRecord,
} from '@nawba/shared';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const run = randomUUID().slice(0, 8);
const password = randomBytes(18).toString('base64url');
const amounts = {
  base: 6_000_000,
  bonus: 200_000,
  absence: 0,
  advance: 0,
  premium: 50,
  relief: false,
};

/**
 * Payroll against a real PostgreSQL database, triggers included. Payslip
 * versions cannot be deleted, so every run works in two new organizations.
 */
describe('Payroll integration', () => {
  let app: INestApplication;
  let db: PrismaService;
  let organizationId = '';
  let branchId = '';
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    const databaseUrl = process.env.DEMO_DATABASE_URL;
    if (!databaseUrl) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = databaseUrl;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    db = app.get(PrismaService);
    await createPeople();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  async function createOrganization(label: string) {
    const organization = await db.organization.create({
      data: { name: `${label} ${run}`, branches: { create: { name: 'Main' } } },
      include: { branches: true },
    });
    return { id: organization.id, branchId: organization.branches[0].id };
  }

  function hire(number: string, employmentType: string, startDate: string) {
    return db.employee.create({
      data: {
        organizationId,
        branchId,
        employeeNumber: `${number}-${run}`,
        fullName: `Test ${number}`,
        employmentType,
        startDate: new Date(startDate),
      },
    });
  }

  async function signIn(name: string, role: string, orgId: string, employeeId?: string) {
    const email = `${name}-${run}@example.test`;
    const user = await db.user.create({
      data: {
        organizationId: orgId,
        email,
        fullName: `Test ${name}`,
        passwordHash: await hash(password, 4),
        employeeId,
      },
    });
    const { id: roleId } = await db.role.upsert({
      where: { organizationId_name: { organizationId: orgId, name: role } },
      create: { organizationId: orgId, name: role },
      update: {},
    });
    await db.userRole.create({
      data: { userId: user.id, roleId, organizationId: orgId },
    });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(201);
    tokens[name] = login.body.accessToken as string;
  }

  let worker = { id: '' };
  async function createPeople() {
    const home = await createOrganization('Payroll');
    const other = await createOrganization('Other');
    organizationId = home.id;
    branchId = home.branchId;
    worker = await hire('FULL', 'full_time', '2025-03-01');
    await signIn('accountant', 'accountant', home.id);
    await signIn('admin', 'company_admin', home.id);
    await signIn('worker', 'employee', home.id, worker.id);
    await signIn('outsider', 'company_admin', other.id);
  }

  const post = (as: string, path: string, body: object) =>
    request(app.getHttpServer())
      .post(`/api/payroll/${path}`)
      .set('Authorization', `Bearer ${tokens[as]}`)
      .send(body);
  const read = (as: string, path: string) =>
    request(app.getHttpServer())
      .get(`/api/payroll${path}`)
      .set('Authorization', `Bearer ${tokens[as]}`);
  const draft = (employeeId: string, month: string, change: object = {}) =>
    post('accountant', 'draft', {
      employeeId,
      month,
      revision: 0,
      ...amounts,
      ...change,
    });

  async function slipOf(employeeId: string, month: string) {
    const { body } = await read('accountant', `?month=${month}`).expect(200);
    const view = body as PayrollMonthView;
    const slip = view.slips.find((entry) => entry.employeeId === employeeId);
    if (!slip) throw new Error('Payslip not found');
    return { view, slip: slip as PayslipRecord };
  }

  let slipId = '';

  it('keeps four versions from draft to payment, with their authors', async () => {
    const created = await draft(worker.id, '2026-10').expect(201);
    slipId = created.body.id as string;
    await draft(worker.id, '2026-10', { revision: 1, bonus: 300_000 }).expect(201);
    await post('admin', `${slipId}/approve`, { revision: 2 }).expect(201);
    await post('accountant', `${slipId}/pay`, {
      revision: 3,
      reference: `REF-${run}`,
    }).expect(201);

    const { body } = await read('accountant', `/${slipId}/history`).expect(200);
    const versions = body as PayrollRevisionView[];
    expect(
      versions.map(({ revision, status, actorName }) => [revision, status, actorName]),
    ).toEqual([
      [1, 'draft', 'Test accountant'],
      [2, 'draft', 'Test accountant'],
      [3, 'approved', 'Test admin'],
      [4, 'paid', 'Test accountant'],
    ]);
    expect(versions[1].changes).toContainEqual({
      key: 'bonus',
      before: 200_000,
      after: 300_000,
    });
    expect(versions[3].changes).toEqual([
      { key: 'status', before: 'approved', after: 'paid' },
    ]);
  });

  it('stores a payslip that anyone can recompute', async () => {
    const { slip } = await slipOf(worker.id, '2026-10');
    expect(slip.snapshot.rules).toBe('DZ-2026-monthly-v2');
    expect(verifySnapshot(slip.snapshot).status).toBe('match');
  });

  it('keeps the history from workers and other organizations', async () => {
    await read('worker', `/${slipId}/history`).expect(403);
    await read('outsider', `/${slipId}/history`).expect(404);
    await read('outsider', `/employees/${worker.id}`).expect(404);
    const mine = await read('worker', '/mine').expect(200);
    expect(mine.body).toHaveLength(1);
  });

  it('refuses in the database to edit an approved payslip', async () => {
    await expect(
      db.payrollSlip.update({
        where: { id: slipId },
        data: { snapshot: { net: 1 }, revision: { increment: 1 } },
      }),
    ).rejects.toThrow('approved payslip');
  });

  it('refuses in the database to change or delete a stored version', async () => {
    await expect(
      db.payrollRevision.updateMany({
        where: { slipId },
        data: { status: 'draft' },
      }),
    ).rejects.toThrow('append-only');
    await expect(
      db.payrollRevision.deleteMany({ where: { slipId } }),
    ).rejects.toThrow('append-only');
    expect(await db.payrollRevision.count({ where: { slipId } })).toBe(4);
  });

  it('pays a part-time employee a share of the full-time base', async () => {
    const { id } = await hire('PART', 'part_time', '2025-03-01');
    await draft(id, '2026-11', { workRate: 40 }).expect(400);
    await draft(id, '2026-11', { workRate: 60 }).expect(201);
    const { slip } = await slipOf(id, '2026-11');
    expect(slip.snapshot).toMatchObject({
      employmentType: 'part_time',
      workRate: 60,
      proratedBase: 3_600_000,
      gross: 3_800_000,
    });
    expect(verifySnapshot(slip.snapshot).status).toBe('match');
    await draft(worker.id, '2026-11', { workRate: 60 }).expect(400);
  });

  it('counts the days of a mid-month hire and rechecks them on approval', async () => {
    const { id } = await hire('LATE', 'full_time', '2026-11-16');
    await draft(id, '2026-10').expect(404);
    await draft(id, '2026-11', { paidDays: 30 }).expect(400);
    await draft(id, '2026-11').expect(201);
    const { slip } = await slipOf(id, '2026-11');
    expect(slip.snapshot).toMatchObject({
      paidDays: 15,
      daysInMonth: 30,
      proratedBase: 3_000_000,
    });
    await db.employee.update({
      where: { id },
      data: { startDate: new Date('2026-11-10') },
    });
    await post('admin', `${slip.id}/approve`, { revision: 1 }).expect(409);
    await draft(id, '2026-11', { revision: 1 }).expect(201);
    await post('admin', `${slip.id}/approve`, { revision: 2 }).expect(201);
  });

  it('opens 2027 with a warning stored in the payslip', async () => {
    await draft(worker.id, '2027-01').expect(201);
    const { view, slip } = await slipOf(worker.id, '2027-01');
    expect(view.rules).toEqual({
      id: 'DZ-2026-monthly-v2',
      reviewedThrough: '2026-12',
      confirmed: false,
    });
    expect(slip.snapshot.rulesConfirmed).toBe(false);
  });
});
