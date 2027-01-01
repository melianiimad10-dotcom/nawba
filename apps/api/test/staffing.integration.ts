import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { addRotaDays, type StaffingDto } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PATH = '/api/staffing/simulate';
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const SECRET = 'private medical detail';
const today = () => new Date().toISOString().slice(0, 10);
const day = (offset: number) => addRotaDays(today(), 7 + offset);

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Absence simulation against PostgreSQL', () => {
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
      await prisma.publicHoliday.deleteMany({ where });
      await prisma.leaveRequest.deleteMany({ where });
      await prisma.leaveType.deleteMany({ where });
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

  /**
   * Morning: Away and Leave. Night, the day before the first day: Night.
   * Free has no shift. Other works in the second branch.
   */
  function accountFactory(organizationId: string) {
    const account = async (name: string, more: { branchId?: string; employeeId?: string }) => {
      const role = await prisma.role.create({ data: { organizationId, name } });
      const user = await prisma.user.create({
        data: {
          organizationId,
          ...more,
          email: `staffing-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName: name,
          userRoles: { create: { roleId: role.id, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
      return { userId: user.id, headers: { Authorization: `Bearer ${token}` } };
    };
    return account;
  }

  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Staffing test', timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const second = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
    const scope = { organizationId, branchId: branch.id };
    const hire = async (fullName: string, branchId = branch.id) =>
      (
        await prisma.employee.create({
          data: {
            organizationId,
            branchId,
            employeeNumber: fullName,
            fullName,
            startDate: new Date('2025-01-01'),
          },
        })
      ).id;
    const ids = {
      away: await hire('Away'),
      leave: await hire('Leave'),
      night: await hire('Night'),
      free: await hire('Free'),
      other: await hire('Other', second.id),
    };
    const morning = await assignShifts(scope, ids);
    const account = accountFactory(organizationId);
    const admin = await account('company_admin', {});
    const type = await prisma.leaveType.create({
      data: { organizationId, name: SECRET, code: 'T' },
    });
    await prisma.leaveRequest.create({
      data: {
        ...scope,
        employeeId: ids.leave,
        leaveTypeId: type.id,
        startDate: new Date(day(0)),
        endDate: new Date(day(0)),
        days: 1,
        reason: SECRET,
        status: 'approved',
        requestedByUserId: admin.userId,
      },
    });
    await prisma.publicHoliday.create({
      data: { organizationId, date: new Date(day(2)), name: 'Holiday' },
    });
    return {
      ids,
      morning,
      body: { branchId: branch.id, from: day(0), days: 4, absentIds: [ids.away] },
      admin: admin.headers,
      manager: (await account('branch_manager', { branchId: branch.id })).headers,
      elsewhere: { branchId: second.id },
      account,
    };
  }

  const counts = async () => {
    const tables = await prisma.$queryRaw<{ name: string }[]>`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;
    const result: Record<string, string> = {};
    for (const { name } of tables) {
      // The digest covers the content, so an update is seen as well as a new row.
      const [row] = await prisma.$queryRawUnsafe<{ digest: string }[]>(
        `SELECT count(*) || ':' || coalesce(md5(string_agg(t::text, '' ORDER BY t::text)), '') AS digest FROM "${name}" t`,
      );
      result[name] = row.digest;
    }
    return result;
  };

  it('finds the gaps, leave, night rest and holiday, and writes nothing', async () => {
    const { ids, morning, body, manager } = await company();
    const before = await counts();
    const { body: found, text } = await http().post(PATH).set(manager).send(body).expect(200);
    expect(await counts()).toEqual(before);

    const result = found as StaffingDto;
    const cells = result.cells.filter(({ shiftId }) => shiftId === morning);
    expect(
      cells.map(({ planned, onLeave, absent, present, minimum, missing }) => [
        planned,
        onLeave,
        absent,
        present,
        minimum,
        missing,
      ]),
    ).toEqual([
      [2, 1, 1, 0, 2, 2],
      [2, 0, 1, 1, 2, 1],
      [2, 0, 1, 1, 0, 0],
      [2, 0, 1, 1, 2, 1],
    ]);
    expect(result.holidays).toEqual([{ date: day(2), name: 'Holiday' }]);
    const candidates = result.gaps.map((gap) => gap.candidates.map(({ employeeId }) => employeeId));
    // The night ends at 6:00 on the first day: two hours of rest are not enough.
    expect(candidates[0]).toEqual([ids.free]);
    expect(candidates[1].sort()).toEqual([ids.free, ids.night].sort());
    expect(result.gaps[0]).toMatchObject({ missing: 2, suggested: [ids.free] });
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(ids.other);
  });

  it('staffs a holiday and uses a minimum only when asked', async () => {
    const { morning, body, admin } = await company();
    const { body: found } = await http()
      .post(PATH)
      .set(admin)
      .send({ ...body, staffHolidays: true, minimums: [{ shiftId: morning, staff: 1 }] })
      .expect(200);
    const missing = (found as StaffingDto).cells
      .filter(({ shiftId }) => shiftId === morning)
      .map((cell) => cell.missing);
    expect(missing).toEqual([1, 0, 0, 0]);
  });

  it('keeps other branches, companies, employees and accountants out', async () => {
    const [ours, theirs] = [await company(), await company()];
    const { account, elsewhere, body, ids } = ours;
    const callers = [
      await account('hr_manager', {}).then(({ headers }) => ({ headers, status: 200 })),
      { headers: theirs.admin, status: 404 },
      { headers: theirs.manager, status: 404 },
      { headers: (await account('accountant', {})).headers, status: 403 },
      {
        headers: (await account('employee', { branchId: body.branchId, employeeId: ids.free })).headers,
        status: 403,
      },
    ];
    for (const { headers, status } of callers) {
      await http().post(PATH).set(headers).send(body).expect(status);
    }
    await http().post(PATH).send(body).expect(401);
    // The branch manager of the first branch asks about the second one.
    await http()
      .post(PATH)
      .set(ours.manager)
      .send({ ...body, ...elsewhere, absentIds: [] })
      .expect(403);
  });

  it('refuses records of another branch or company, and dates out of range', async () => {
    const [ours, theirs] = [await company(), await company()];
    const send = (more: object) =>
      http()
        .post(PATH)
        .set(ours.admin)
        .send({ ...ours.body, ...more });
    const answers = [
      await send({ absentIds: [ours.ids.other] }).expect(400),
      await send({ absentIds: [theirs.ids.free] }).expect(400),
      await send({ absentIds: [randomUUID()] }).expect(400),
    ];
    expect(new Set(answers.map(({ text }) => text)).size).toBe(1);
    await send({ minimums: [{ shiftId: theirs.morning, staff: 1 }] }).expect(400);
    await send({ from: addRotaDays(today(), -2) }).expect(400);
    await send({ from: addRotaDays(today(), 92) }).expect(400);
    await send({ days: 15 }).expect(400);
  });
  async function assignShifts(
    scope: { organizationId: string; branchId: string },
    ids: { away: string; leave: string; night: string },
  ) {
    const shift = async (name: string, startMinute: number, endMinute: number) =>
      (
        await prisma.shift.create({
          data: {
            ...scope,
            name,
            startMinute,
            endMinute,
            workingDays: EVERY_DAY,
            effectiveFrom: new Date('2025-01-01'),
          },
        })
      ).id;
    const morning = await shift('Morning', 480, 960);
    const night = await shift('Night', 1320, 360);
    const assign = (employeeId: string, shiftId: string, from: string, to: string) =>
      prisma.shiftAssignment.create({
        data: {
          ...scope,
          employeeId,
          shiftId,
          effectiveFrom: new Date(from),
          effectiveTo: new Date(to),
        },
      });
    await assign(ids.away, morning, day(0), day(3));
    await assign(ids.leave, morning, day(0), day(3));
    await assign(ids.night, night, day(-1), day(-1));

    return morning;
  }
});
