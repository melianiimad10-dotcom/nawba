import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  addRotaDays,
  rotaWeekday,
  type AddedHolidaysDto,
  type AttendanceDashboard,
  type AttendanceReport,
  type FairnessDto,
  type HolidayDto,
  type MyAttendanceDayDto,
  type PayrollMonthView,
  type PresenceTimeline,
  type RotaPreviewDto,
} from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

type Headers = { Authorization: string };
const toDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const TODAY = new Date().toISOString().slice(0, 10);
/** The last such weekday at least a week ago: finished, and still counted. */
const lastDay = (weekday: number) => {
  const week = Array.from({ length: 7 }, (_, index) => addRotaDays(TODAY, -8 - index));
  return week.find((date) => rotaWeekday(date) === weekday) ?? '';
};
const HOLIDAY = lastDay(2);
const FRIDAY = lastDay(5);
const DAY_BEFORE = addRotaDays(HOLIDAY, -1);
const DAY_AFTER = addRotaDays(HOLIDAY, 1);
const MONTH = HOLIDAY.slice(0, 7);
/** Registers that refuse deletions, except from the owner of the tables. */
const SEALED = ['audit_logs', 'attendance_ledger', 'attendance_events', 'payroll_revisions', 'payroll_slips'];

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Public holidays against PostgreSQL', () => {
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
      await prisma.$transaction(async (tx) => {
        for (const table of SEALED) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
        }
        await tx.auditLog.deleteMany({ where });
        await tx.attendanceLedger.deleteMany({ where });
        await tx.attendanceEvent.deleteMany({ where });
        await tx.payrollRevision.deleteMany({ where });
        await tx.payrollSlip.deleteMany({ where });
        for (const table of SEALED) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
        }
      });
      await prisma.publicHoliday.deleteMany({ where });
      await prisma.attendanceSession.deleteMany({ where });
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
  async function get<T>(path: string, as: Headers): Promise<T> {
    return (await http().get(`/api${path}`).set(as).expect(200)).body as T;
  }
  const add = (as: Headers, ...dates: string[]) =>
    http()
      .post('/api/holidays')
      .set(as)
      .send({ days: dates.map((date) => ({ date, name: 'Test day' })) });
  const remove = (as: Headers, id: string) => http().delete(`/api/holidays/${id}`).set(as);
  async function added(as: Headers, ...dates: string[]) {
    return (await add(as, ...dates).expect(201)).body as AddedHolidaysDto;
  }

  /**
   * Four people. "home" has the day shift and did not come on the holiday,
   * "came" did. "before" worked the night before it, "during" the night of it.
   */
  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Holiday test', timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const scope = { organizationId, branchId: branch.id };
    const since = { effectiveFrom: toDate('2025-01-01') };
    const workingDays = [7, 1, 2, 3, 4];
    const newShift = (name: string, startMinute: number, endMinute: number) =>
      prisma.shift.create({
        data: { ...scope, ...since, name, startMinute, endMinute, workingDays },
      });
    const [day, night] = [await newShift('Day', 480, 960), await newShift('Night', 1320, 360)];
    const person = async (fullName: string, shiftId: string) => {
      const { id: employeeId } = await prisma.employee.create({
        data: { ...scope, employeeNumber: fullName, fullName, startDate: toDate('2025-01-01') },
      });
      await prisma.shiftAssignment.create({ data: { ...scope, ...since, employeeId, shiftId } });
      return employeeId;
    };
    const home = await person('home', day.id);
    const came = await person('came', day.id);
    const before = await person('before', night.id);
    const during = await person('during', night.id);
    const punch = async (employeeId: string, start: string, end: string) => {
      for (const [type, at] of [['check_in', start], ['check_out', end]] as const) {
        await prisma.attendanceEvent.create({
          data: { ...scope, employeeId, type, occurredAt: new Date(at) },
        });
      }
    };
    await punch(came, `${HOLIDAY}T07:30:00Z`, `${HOLIDAY}T15:00:00Z`);
    await punch(came, `${FRIDAY}T07:00:00Z`, `${FRIDAY}T15:00:00Z`);
    await punch(before, `${DAY_BEFORE}T21:00:00Z`, `${HOLIDAY}T05:00:00Z`);
    await punch(during, `${HOLIDAY}T21:00:00Z`, `${DAY_AFTER}T05:00:00Z`);
    const account = async (name: string, more: { branchId?: string; employeeId?: string } = {}) => {
      const role = await prisma.role.create({ data: { organizationId, name } });
      const user = await prisma.user.create({
        data: {
          organizationId,
          ...more,
          email: `holiday-${randomUUID()}@example.test`,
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
      nightId: night.id,
      people: { home, came, before, during },
      admin: await account('company_admin'),
      hr: await account('hr_manager'),
      accountant: await account('accountant'),
      manager: await account('branch_manager', { branchId: branch.id }),
      employee: await account('employee', { branchId: branch.id, employeeId: home }),
    };
  }
  type Company = Awaited<ReturnType<typeof company>>;

  /** Status of each person on one date, in every place that shows it. */
  async function statuses(ours: Company, date: string) {
    const names = Object.keys(ours.people) as (keyof Company['people'])[];
    const of = (rows: { employeeId: string; status: string }[]) =>
      Object.fromEntries(
        names.map((name) => [
          name,
          rows.find(({ employeeId }) => employeeId === ours.people[name])?.status,
        ]),
      );
    const dashboard = await get<AttendanceDashboard>(
      `/attendance/dashboard?date=${date}`,
      ours.admin,
    );
    const presence = await get<PresenceTimeline>(`/attendance/presence?date=${date}`, ours.admin);
    const report = await get<AttendanceReport>(
      `/reports/attendance?from=${date}&to=${date}`,
      ours.admin,
    );
    const planned = presence.rows.flatMap(({ employeeId, shifts }) =>
      shifts.filter((shift) => shift.date === date).map(({ status }) => ({ employeeId, status })),
    );
    expect(of(planned)).toEqual(of(dashboard.rows));
    expect(of(report.rows)).toEqual(of(dashboard.rows));
    expect(report.totals.absent).toBe(dashboard.absent);
    return of(dashboard.rows);
  }

  async function issues(ours: Company) {
    const { employees } = await get<PayrollMonthView>(`/payroll?month=${MONTH}`, ours.accountant);
    return Object.fromEntries(
      Object.entries(ours.people).map(([name, id]) => [
        name,
        employees.find((employee) => employee.id === id)?.attendanceIssues ?? -1,
      ]),
    );
  }

  const storedStatus = async (ours: Company) =>
    (
      await prisma.attendanceSession.findFirstOrThrow({
        where: { employeeId: ours.people.home, date: toDate(HOLIDAY) },
      })
    ).status;

  it('turns an absence into a day off everywhere, and back when removed', async () => {
    const ours = await company();
    const mine = async () =>
      (
        await get<MyAttendanceDayDto[]>(
          `/me/attendance?from=${HOLIDAY}&to=${HOLIDAY}`,
          ours.employee,
        )
      )[0].status;
    const recalculate = () =>
      http()
        .post('/api/attendance/recalculate')
        .set(ours.admin)
        .send({ employeeId: ours.people.home, date: HOLIDAY })
        .expect(201);
    const plain = { home: 'absent', came: 'late', before: 'absent', during: 'present' };
    expect(await statuses(ours, HOLIDAY)).toEqual(plain);
    expect(await mine()).toBe('absent');
    expect((await recalculate()).body).toMatchObject({ status: 'absent' });
    const issuesBefore = await issues(ours);
    const nightBefore = await statuses(ours, DAY_BEFORE);
    const dayAfter = await statuses(ours, DAY_AFTER);

    const { added: days, issuedMonths } = await added(ours.admin, HOLIDAY);
    expect(issuedMonths).toEqual([]);
    expect(await statuses(ours, HOLIDAY)).toEqual({ ...plain, home: 'off', before: 'off' });
    expect(await mine()).toBe('off');
    expect(await storedStatus(ours)).toBe('off');
    expect((await recalculate()).body).toMatchObject({ status: 'off' });
    // Nights belong to the day they start: the days around do not move.
    expect(nightBefore).toMatchObject({ before: 'present', during: 'absent' });
    expect(await statuses(ours, DAY_BEFORE)).toEqual(nightBefore);
    expect(await statuses(ours, DAY_AFTER)).toEqual(dayAfter);
    // One absence less to check for those who stayed home, nothing else.
    const { home, came, before, during } = issuesBefore;
    expect(await issues(ours)).toEqual({ home: home - 1, came, before: before - 1, during });

    await remove(ours.admin, days[0].id).expect(200);
    expect(await statuses(ours, HOLIDAY)).toEqual(plain);
    expect(await storedStatus(ours)).toBe('absent');
    expect(await issues(ours)).toEqual(issuesBefore);
    const audit = await prisma.auditLog.findMany({
      where: { organizationId: ours.organizationId, entityType: 'public_holiday' },
      orderBy: { action: 'asc' },
    });
    expect(audit.map(({ action, before: was, after }) => [action, was, after])).toEqual([
      ['holiday.added', null, { date: HOLIDAY, name: 'Test day' }],
      ['holiday.removed', { date: HOLIDAY, name: 'Test day' }, null],
    ]);
  }, 60_000);

  it('keeps a holiday once a payslip of its month is approved', async () => {
    const ours = await company();
    const { added: days } = await added(ours.hr, HOLIDAY);
    const draft = {
      employeeId: ours.people.home,
      month: MONTH,
      revision: 0,
      base: 6_000_000,
      bonus: 0,
      absence: 0,
      advance: 0,
      premium: 50,
      relief: false,
    };
    const { body } = await http()
      .post('/api/payroll/draft')
      .set(ours.accountant)
      .send(draft)
      .expect(201);
    await http()
      .post(`/api/payroll/${(body as { id: string }).id}/approve`)
      .set(ours.admin)
      .send({ revision: 1 })
      .expect(201);
    await remove(ours.admin, days[0].id).expect(409);
    expect(await statuses(ours, HOLIDAY)).toMatchObject({ home: 'off' });
    // Adding stays possible, and says that the payslips do not move.
    const other = HOLIDAY.endsWith('-15') ? `${MONTH}-16` : `${MONTH}-15`;
    expect((await added(ours.admin, other)).issuedMonths).toEqual([MONTH]);
  });

  it('counts a holiday worked once, in the past and in the weeks proposed', async () => {
    const ours = await company();
    const burden = async () => {
      const { rows } = await get<FairnessDto>(
        `/shifts/fairness?branchId=${ours.branchId}`,
        ours.admin,
      );
      return Object.fromEntries(
        rows.map(({ employeeName, nights, points }) => [employeeName, [nights, points]]),
      );
    };
    const usual = { home: [0, 0], came: [0, 1], before: [1, 1], during: [1, 1] };
    expect(await burden()).toEqual(usual);
    // The Friday was already a weekend day.
    await added(ours.admin, HOLIDAY, FRIDAY);
    expect(await burden()).toEqual({ ...usual, came: [0, 2], during: [1, 2] });

    const sunday = addRotaDays(TODAY, 14 - (rotaWeekday(TODAY) % 7));
    const body = {
      branchId: ours.branchId,
      from: sunday,
      weeks: 1,
      needs: [{ shiftId: ours.nightId, staff: 1 }],
    };
    const preview = async () =>
      (await http().post('/api/shifts/rota/preview').set(ours.admin).send(body).expect(200))
        .body as RotaPreviewDto;
    const plain = await preview();
    await added(ours.admin, addRotaDays(sunday, 2));
    const counted = await preview();
    const points = [plain, counted].map(({ plan }) => plan.weeks[0].assignments[0].points);
    expect(points).toEqual([5, 6]);
    await http()
      .post('/api/shifts/rota/apply')
      .set(ours.admin)
      .send({ ...body, digest: plain.digest })
      .expect(409);
  });

  it('lets everyone read, two roles write, and keeps other companies out', async () => {
    const [ours, theirs] = [await company(), await company()];
    const { added: days } = await added(ours.hr, HOLIDAY);
    const path = `/holidays?year=${HOLIDAY.slice(0, 4)}`;
    for (const as of [ours.admin, ours.hr, ours.accountant, ours.manager, ours.employee]) {
      expect(await get<HolidayDto[]>(path, as)).toEqual(days);
    }
    for (const as of [ours.accountant, ours.manager, ours.employee]) {
      await add(as, DAY_AFTER).expect(403);
      await remove(as, days[0].id).expect(403);
    }
    await http().get(`/api${path}`).expect(401);
    expect(await get<HolidayDto[]>(path, theirs.admin)).toEqual([]);
    await remove(theirs.admin, days[0].id).expect(404);
    expect(await statuses(theirs, HOLIDAY)).toMatchObject({ home: 'absent' });
    expect(await get<HolidayDto[]>(path, ours.admin)).toEqual(days);
    await add(ours.admin, '2026-02-30').expect(400);
    await add(ours.admin, DAY_AFTER, DAY_AFTER).expect(400);
    await http().get('/api/holidays?year=1900').set(ours.admin).expect(400);
  });

  it('keeps one of two identical requests sent together', async () => {
    const ours = await company();
    const sent = await Promise.all([
      add(ours.admin, HOLIDAY, DAY_AFTER),
      add(ours.hr, DAY_AFTER, HOLIDAY),
    ]);
    expect(sent.map(({ status }) => status).sort()).toEqual([201, 409]);
    // All or nothing: the new date is not kept when the other one exists.
    await add(ours.admin, DAY_BEFORE, HOLIDAY).expect(409);
    const where = { organizationId: ours.organizationId };
    const days = await prisma.publicHoliday.findMany({ where });
    expect(days).toHaveLength(2);
    const gone = await Promise.all([1, 2].map(() => remove(ours.admin, days[0].id)));
    expect(gone.map(({ status }) => status).sort()).toEqual([200, 404]);
    const count = (action: string) => prisma.auditLog.count({ where: { ...where, action } });
    expect([await count('holiday.added'), await count('holiday.removed')]).toEqual([2, 1]);
  });
});
