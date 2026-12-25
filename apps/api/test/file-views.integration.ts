import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { FileViewPage } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

type Auth = { Authorization: string };
const PROTECTED = ['employee_file_views', 'audit_logs', 'payroll_revisions', 'payroll_slips'];

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Register of opened files against PostgreSQL', () => {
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

  afterAll(async () => {
    const where = { organizationId: { in: organizationIds } };
    try {
      // These registers refuse deletions: one transaction restores the protections.
      await prisma.$transaction(async (tx) => {
        for (const table of PROTECTED)
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        await tx.employeeFileView.deleteMany({ where });
        await tx.auditLog.deleteMany({ where });
        await tx.payrollRevision.deleteMany({ where });
        await tx.payrollSlip.deleteMany({ where });
        for (const table of PROTECTED)
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
      });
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

  const http = () => request(app.getHttpServer());

  async function account(
    organizationId: string,
    name: string,
    more: { branchId?: string; employeeId?: string } = {},
  ): Promise<Auth> {
    const key = { organizationId, name };
    const role =
      (await prisma.role.findFirst({ where: key })) ??
      (await prisma.role.create({ data: key }));
    const user = await prisma.user.create({
      data: {
        organizationId,
        ...more,
        email: `views-${randomUUID()}@example.test`,
        passwordHash: 'x',
        fullName: `Viewer ${name}`,
        userRoles: { create: { roleId: role.id, organizationId } },
      },
    });
    const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
    return { Authorization: `Bearer ${token}` };
  }

  /** Two branches, two people, one HR record and one payslip. */
  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'File views test', timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const other = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
    const hire = (employeeNumber: string) =>
      prisma.employee.create({
        data: {
          organizationId,
          branchId: branch.id,
          employeeNumber,
          fullName: `Person ${employeeNumber}`,
          startDate: new Date('2025-01-01'),
        },
      });
    const person = await hire('1');
    const colleague = await hire('2');
    const record = await prisma.hrRecord.create({
      data: {
        organizationId,
        employeeId: person.id,
        kind: 'contract',
        title: 'CDD',
        detail: 'Reference',
        stage: 'signed',
        start: new Date('2026-01-01'),
        notes: '',
        steps: [],
      },
    });
    return {
      organizationId,
      branchId: branch.id,
      person,
      record,
      admin: await account(organizationId, 'company_admin'),
      hr: await account(organizationId, 'hr_manager'),
      accountant: await account(organizationId, 'accountant'),
      manager: await account(organizationId, 'branch_manager', { branchId: branch.id }),
      elsewhere: await account(organizationId, 'branch_manager', { branchId: other.id }),
      self: await account(organizationId, 'employee', {
        branchId: branch.id,
        employeeId: person.id,
      }),
      colleague: await account(organizationId, 'employee', {
        branchId: branch.id,
        employeeId: colleague.id,
      }),
    };
  }

  /** Lines about one person, oldest first, as `role section`. */
  async function lines(employeeId: string) {
    const rows = await prisma.employeeFileView.findMany({
      where: { employeeId },
      orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ viewerRole, section }) => `${viewerRole} ${section}`);
  }

  async function draftSlip(auth: Auth, employeeId: string) {
    const draft = {
      employeeId,
      month: '2026-11',
      revision: 0,
      base: 6_000_000,
      bonus: 0,
      absence: 0,
      advance: 0,
      premium: 50,
      relief: false,
      workRate: 100,
    };
    const { body } = await http().post('/api/payroll/draft').set(auth).send(draft).expect(201);
    return (body as { id: string }).id;
  }

  it('records each hooked route once in fifteen minutes', async () => {
    const ours = await company();
    const { id } = ours.person;
    const slip = await draftSlip(ours.accountant, id);
    const profile = `/api/employees/${id}`;
    await http().get(profile).set(ours.manager).expect(200);
    expect(await lines(id)).toEqual(['branch_manager profile']);
    await http().patch(profile).set(ours.hr).send({}).expect(200);
    const move = { branchId: ours.branchId };
    await http().post(`${profile}/transfer`).set(ours.admin).send(move).expect(201);
    await http().post(`${profile}/status`).set(ours.manager).send({ status: 'active' }).expect(201);
    await http().get(`/api/hr/${ours.record.id}/history`).set(ours.hr).expect(200);
    await http().get(`/api/payroll/employees/${id}`).set(ours.accountant).expect(200);
    await http().get(`/api/payroll/${slip}/history`).set(ours.admin).expect(200);
    const expected = [
      'branch_manager profile',
      'hr_manager profile',
      'company_admin profile',
      'hr_manager hr',
      'accountant payroll',
      'company_admin payroll',
    ];
    expect(await lines(id)).toEqual(expected);

    // The same people come back: nothing new, whichever route they use.
    await http().get(profile).set(ours.hr).expect(200);
    await http().get(`/api/payroll/${slip}/history`).set(ours.accountant).expect(200);
    expect(await lines(id)).toEqual(expected);
  });

  it('writes the line for a status change opened first through it', async () => {
    const { person, hr } = await company();
    const path = `/api/employees/${person.id}/status`;
    await http().post(path).set(hr).send({ status: 'active' }).expect(201);
    expect(await lines(person.id)).toEqual(['hr_manager profile']);
  });

  it('keeps one line for eight parallel requests', async () => {
    const { person, hr } = await company();
    const open = () => http().get(`/api/employees/${person.id}`).set(hr).expect(200);
    await Promise.all(Array.from({ length: 8 }, open));
    expect(await lines(person.id)).toHaveLength(1);
  });

  it.each([
    [14, 1],
    [16, 2],
  ])('after %i minutes the same person leaves %i line(s)', async (minutes, count) => {
    const { organizationId, person, hr } = await company();
    const viewer = await prisma.user.findFirstOrThrow({
      where: { organizationId, fullName: 'Viewer hr_manager' },
    });
    await prisma.employeeFileView.create({
      data: {
        organizationId,
        employeeId: person.id,
        userId: viewer.id,
        viewerRole: 'hr_manager',
        section: 'profile',
        openedAt: new Date(Date.now() - minutes * 60_000),
      },
    });
    await http().get(`/api/employees/${person.id}`).set(hr).expect(200);
    expect(await lines(person.id)).toHaveLength(count);
  });

  it('records neither one’s own file, nor lists, nor refused attempts', async () => {
    const ours = await company();
    const theirs = await company();
    const { id } = ours.person;
    const slip = await draftSlip(ours.accountant, id);
    await http().get(`/api/employees/${id}`).set(ours.self).expect(200);
    await http().get('/api/payroll/mine').set(ours.self).expect(200);
    await http().get('/api/employees').set(ours.hr).expect(200);
    await http().get('/api/hr').set(ours.hr).expect(200);
    await http().get('/api/payroll?month=2026-11').set(ours.accountant).expect(200);

    const refused: [Auth, string, number][] = [
      [ours.colleague, `/api/employees/${id}`, 403],
      [ours.elsewhere, `/api/employees/${id}`, 403],
      [ours.accountant, `/api/employees/${id}`, 403],
      [theirs.admin, `/api/employees/${id}`, 403],
      [ours.manager, `/api/hr/${ours.record.id}/history`, 403],
      [ours.hr, `/api/payroll/employees/${id}`, 403],
      [ours.self, `/api/payroll/${slip}/history`, 403],
      [theirs.accountant, `/api/payroll/employees/${id}`, 404],
      [theirs.accountant, `/api/payroll/${slip}/history`, 404],
    ];
    for (const [auth, path, status] of refused)
      await http().get(path).set(auth).expect(status);
    await http().get(`/api/hr/${ours.record.id}/history`).set(theirs.hr).expect(200, []);
    await http().patch(`/api/employees/${id}`).set(ours.elsewhere).send({}).expect(403);
    await http()
      .post(`/api/employees/${id}/status`)
      .set(ours.elsewhere)
      .send({ status: 'active' })
      .expect(403);
    expect(await lines(id)).toEqual([]);
  });

  it('returns no data when the line cannot be written', async () => {
    const { person, hr, record } = await company();
    const failing = jest
      .spyOn(prisma, '$transaction')
      .mockRejectedValue(new Error('register unavailable'));
    try {
      for (const path of [`/api/employees/${person.id}`, `/api/hr/${record.id}/history`]) {
        const { body } = await http().get(path).set(hr).expect(500);
        expect(JSON.stringify(body)).not.toContain(person.fullName);
      }
    } finally {
      failing.mockRestore();
    }
    expect(await lines(person.id)).toEqual([]);
  });

  it('shows the register to its employee and to administrators only', async () => {
    const ours = await company();
    const theirs = await company();
    const { id } = ours.person;
    await http().get(`/api/employees/${id}`).set(ours.manager).expect(200);
    await http().get(`/api/hr/${ours.record.id}/history`).set(ours.hr).expect(200);

    const own = await http().get('/api/file-views/mine').set(ours.self).expect(200);
    const mine = own.body as FileViewPage;
    expect(mine.total).toBe(2);
    expect(mine.items.map(({ section }) => section)).toEqual(['hr', 'profile']);
    expect(own.text).not.toContain('Viewer');
    const far = await http().get('/api/file-views/mine?page=2').set(ours.self).expect(200);
    expect(far.body).toMatchObject({ items: [], total: 2, page: 2 });
    await http().get('/api/file-views/mine?page=0').set(ours.self).expect(400);
    const other = await http().get('/api/file-views/mine').set(ours.colleague).expect(200);
    expect(other.body).toMatchObject({ items: [], total: 0 });

    const inquiry = `/api/file-views/employees/${id}`;
    const named = await http().get(inquiry).set(ours.admin).expect(200);
    expect((named.body as FileViewPage).items.map(({ viewerName }) => viewerName)).toEqual([
      'Viewer hr_manager',
      'Viewer branch_manager',
    ]);
    for (const auth of [ours.manager, ours.hr, ours.accountant, ours.self, ours.colleague])
      await http().get(inquiry).set(auth).expect(403);
    await http().get(inquiry).set(theirs.admin).expect(404);
    const global = await account(theirs.organizationId, 'super_admin');
    await http().get(inquiry).set(global).expect(404);
    await http().get(inquiry).expect(401);
  });

  it('refuses to change or erase a line in the database', async () => {
    const { person, manager } = await company();
    await http().get(`/api/employees/${person.id}`).set(manager).expect(200);
    const where = { employeeId: person.id };
    await expect(
      prisma.employeeFileView.updateMany({ where, data: { viewerRole: 'employee' } }),
    ).rejects.toThrow('append-only');
    await expect(prisma.employeeFileView.deleteMany({ where })).rejects.toThrow('append-only');
    await expect(prisma.$executeRaw`TRUNCATE employee_file_views`).rejects.toThrow('append-only');
    expect(await lines(person.id)).toEqual(['branch_manager profile']);
  });
});
