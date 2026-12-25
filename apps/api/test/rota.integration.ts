import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { addRotaDays, rotaWeekday, type FairnessDto, type RotaPreviewDto } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const today = () => new Date().toISOString().slice(0, 10);

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Fair rota against PostgreSQL', () => {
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
        for (const table of ['audit_logs', 'attendance_ledger', 'attendance_events']) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        }
        await tx.auditLog.deleteMany({ where });
        await tx.attendanceLedger.deleteMany({ where });
        await tx.attendanceEvent.deleteMany({ where });
        for (const table of ['audit_logs', 'attendance_ledger', 'attendance_events']) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
        }
      });
      await prisma.shiftAssignment.deleteMany({ where });
      await prisma.shift.deleteMany({ where });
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

  /** A branch with three people. The first one worked three nights. */
  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Rota test', timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const other = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
    const scope = { organizationId, branchId: branch.id };
    const employees = [];
    for (const number of ['1', '2', '3']) {
      employees.push(
        await prisma.employee.create({
          data: {
            ...scope,
            employeeNumber: number,
            fullName: `Person ${number}`,
            startDate: new Date('2025-01-01'),
          },
        }),
      );
    }
    // Nights outside the weekend, so that the points do not depend on today.
    const dates = [8, 9, 10, 11, 12, 13]
      .map((back) => addRotaDays(today(), -back))
      .filter((date) => ![5, 6].includes(rotaWeekday(date)))
      .slice(0, 3);
    for (const date of dates) {
      for (const [type, at] of [
        ['check_in', `${date}T21:00:00Z`],
        ['check_out', `${addRotaDays(date, 1)}T05:00:00Z`],
      ] as const) {
        await prisma.attendanceEvent.create({
          data: { ...scope, employeeId: employees[0].id, type, occurredAt: new Date(at) },
        });
      }
    }
    const night = await prisma.shift.create({
      data: {
        ...scope,
        name: 'Night',
        startMinute: 1320,
        endMinute: 360,
        workingDays: [7, 1, 2, 3, 4],
        effectiveFrom: new Date('2025-01-01'),
      },
    });
    const account = async (name: string, more: { branchId?: string; employeeId?: string }) => {
      const role = await prisma.role.create({ data: { organizationId, name } });
      const user = await prisma.user.create({
        data: {
          organizationId,
          ...more,
          email: `rota-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName: name,
          userRoles: { create: { roleId: role.id, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
      return { Authorization: `Bearer ${token}` };
    };
    return {
      ...scope,
      employees,
      body: {
        branchId: branch.id,
        from: addRotaDays(today(), 7),
        weeks: 2,
        needs: [{ shiftId: night.id, staff: 1 }],
      },
      admin: await account('company_admin', {}),
      elsewhere: await account('branch_manager', { branchId: other.id }),
      employee: await account('employee', { branchId: branch.id, employeeId: employees[0].id }),
    };
  }

  it('counts nights, proposes the others, and applies the plan once', async () => {
    const ours = await company();
    const fairness = (
      await http().get(`/api/shifts/fairness?branchId=${ours.branchId}`).set(ours.admin).expect(200)
    ).body as FairnessDto;
    expect(fairness.rows.map(({ nights }) => nights)).toEqual([3, 0, 0]);

    const preview = (
      await http().post('/api/shifts/rota/preview').set(ours.admin).send(ours.body).expect(200)
    ).body as RotaPreviewDto;
    const chosen = preview.plan.weeks.flatMap((week) =>
      week.assignments.map(({ employeeId }) => employeeId),
    );
    expect(chosen.sort()).toEqual([ours.employees[1].id, ours.employees[2].id].sort());
    expect(await prisma.shiftAssignment.count({ where: { branchId: ours.branchId } })).toBe(0);

    const apply = () =>
      http()
        .post('/api/shifts/rota/apply')
        .set(ours.admin)
        .send({ ...ours.body, digest: preview.digest });
    const statuses = (await Promise.all([apply(), apply()])).map(({ status }) => status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await prisma.shiftAssignment.count({ where: { branchId: ours.branchId } })).toBe(2);
    expect(
      await prisma.auditLog.count({
        where: { organizationId: ours.organizationId, action: 'shift.rota_applied' },
      }),
    ).toBe(1);

    // The next rota counts the weeks already planned.
    const later = (
      await http()
        .post('/api/shifts/rota/preview')
        .set(ours.admin)
        .send({ ...ours.body, from: addRotaDays(ours.body.from, 14), weeks: 1 })
        .expect(200)
    ).body as RotaPreviewDto;
    expect(later.plan.weeks[0].assignments[0].employeeId).toBe(ours.employees[0].id);
  });

  it('refuses a changed plan and a period in the past', async () => {
    const ours = await company();
    const post = (path: string, body: object) =>
      http().post(`/api/shifts/rota/${path}`).set(ours.admin).send(body);
    await post('apply', { ...ours.body, digest: 'a'.repeat(64) }).expect(409);
    await post('preview', { ...ours.body, from: today() }).expect(400);
    await post('preview', { ...ours.body, weeks: 9 }).expect(400);
  });

  it('keeps other branches, companies and employees out', async () => {
    const [ours, theirs] = [await company(), await company()];
    const path = `/api/shifts/fairness?branchId=${ours.branchId}`;
    await http().get(path).set(ours.elsewhere).expect(403);
    await http().get(path).set(ours.employee).expect(403);
    await http().get(path).set(theirs.admin).expect(404);
    for (const headers of [ours.elsewhere, ours.employee]) {
      await http().post('/api/shifts/rota/preview').set(headers).send(ours.body).expect(403);
    }
    await http().post('/api/shifts/rota/preview').set(theirs.admin).send(ours.body).expect(404);
    const stolen = { ...theirs.body, needs: ours.body.needs };
    await http().post('/api/shifts/rota/preview').set(theirs.admin).send(stolen).expect(400);
  });

  it('shows employees their own share without any name', async () => {
    const ours = await company();
    const { body, text } = await http()
      .get('/api/shifts/fairness/mine')
      .set(ours.employee)
      .expect(200);
    expect(body).toMatchObject({ nights: 3, lowest: expect.any(Number), people: 3 });
    expect(text).not.toMatch(/Person|employeeId/);
    await http().get('/api/shifts/fairness/mine').set(ours.admin).expect(403);
  });
});
