import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  addRotaDays,
  type PresenceTimeline,
  type RollCallDto,
  type RollCallState,
} from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import type { MarkPresentResult } from '../src/roll-call/roll-call.service';

type Headers = { Authorization: string };
const TIMEZONE = 'Africa/Algiers';
const localDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date());
const toDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const SINCE = { effectiveFrom: toDate('2025-01-01') };
const SEALED = ['audit_logs', 'attendance_ledger', 'attendance_events'];
const MIDNIGHT = 1439;

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Roll call against PostgreSQL', () => {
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
        for (const table of SEALED) {
          await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
        }
      });
      await prisma.absenceNote.deleteMany({ where });
      await prisma.publicHoliday.deleteMany({ where });
      await prisma.leaveRequest.deleteMany({ where });
      await prisma.leaveType.deleteMany({ where });
      await prisma.attendanceSession.deleteMany({ where });
      await prisma.shiftAssignment.deleteMany({ where });
      await prisma.shift.deleteMany({ where });
      await prisma.user.deleteMany({ where });
      await prisma.role.deleteMany({ where });
      await prisma.employee.deleteMany({ where });
      await prisma.department.deleteMany({ where });
      await prisma.branch.deleteMany({ where });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    } finally {
      await app?.close();
    }
  }, 60_000);

  const http = () => request(app.getHttpServer());
  const present = (as: Headers, employeeIds: string[]) =>
    http().post('/api/roll-call/present').set(as).send({ employeeIds });
  const note = (as: Headers, employeeId: string, more: object = {}) =>
    http()
      .put('/api/roll-call/absence')
      .set(as)
      .send({ employeeId, date: localDay(), reason: 'sick', justified: true, ...more });
  const setKind = (as: Headers, kind: string) =>
    http().put('/api/organizations/kind').set(as).send({ kind });
  async function roll(as: Headers, query = ''): Promise<RollCallDto> {
    return (await http().get(`/api/roll-call${query}`).set(as).expect(200)).body as RollCallDto;
  }
  const statesOf = (dto: RollCallDto) =>
    Object.fromEntries(dto.people.map(({ name, state }) => [name, state]));

  /** A school with two branches. The first one has the class 1A and four students. */
  async function school() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Roll call test', timezone: TIMEZONE },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const other = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
    const scope = { organizationId, branchId: branch.id };
    const group = await prisma.department.create({ data: { ...scope, name: '1A' } });
    const newShift = (name: string, startMinute: number, endMinute: number, graceMinutes = 0) =>
      prisma.shift.create({
        data: { ...scope, ...SINCE, name, startMinute, endMinute, graceMinutes, workingDays: EVERY_DAY },
      });
    const person = async (fullName: string, shiftId?: string, departmentId?: string) => {
      const { id: employeeId } = await prisma.employee.create({
        data: { ...scope, departmentId, employeeNumber: fullName, fullName, startDate: SINCE.effectiveFrom },
      });
      if (shiftId) {
        await prisma.shiftAssignment.create({ data: { ...scope, ...SINCE, employeeId, shiftId } });
      }
      return employeeId;
    };
    const account = async (name: string, more: { branchId?: string; employeeId?: string } = {}) => {
      const role = await prisma.role.upsert({
        where: { organizationId_name: { organizationId, name } },
        create: { organizationId, name },
        update: {},
      });
      const user = await prisma.user.create({
        data: {
          organizationId,
          ...more,
          email: `roll-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName: name,
          userRoles: { create: { roleId: role.id, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
      return { Authorization: `Bearer ${token}` };
    };
    // Started at midnight, with a full day of grace: an arrival now is never late.
    const allDay = await newShift('All day', 0, MIDNIGHT, MIDNIGHT);
    const strict = await newShift('Strict', 0, MIDNIGHT);
    const evening = await newShift('Evening', MIDNIGHT - 1, MIDNIGHT);
    const people = {
      amine: await person('amine', allDay.id, group.id),
      basma: await person('basma', strict.id, group.id),
      chaima: await person('chaima', evening.id, group.id),
      djamel: await person('djamel'),
    };
    const elsewhere = await account('branch_manager', { branchId: other.id });
    return {
      ...scope,
      otherBranchId: other.id,
      groupId: group.id,
      allDayId: allDay.id,
      people,
      person,
      account,
      newShift,
      elsewhere,
      admin: await account('company_admin'),
      hr: await account('hr_manager'),
      accountant: await account('accountant'),
      employee: await account('employee', { branchId: branch.id, employeeId: people.amine }),
    };
  }
  type School = Awaited<ReturnType<typeof school>>;

  const arrivals = (ours: School, employeeId: string) =>
    prisma.attendanceEvent.findMany({ where: { organizationId: ours.organizationId, employeeId } });

  it('says who is here, who is missing and who is due later', async () => {
    const ours = await school();
    const { amine, basma, chaima, djamel } = ours.people;
    const before = await roll(ours.admin);
    expect(before).toMatchObject({ date: localDay(), open: true, timezone: TIMEZONE });
    expect(before.totals).toEqual({ expected: 3, present: 0, late: 0, missing: 2 });
    expect(before.people.map(({ name }) => name)).toEqual(['amine', 'basma', 'chaima', 'djamel']);
    expect(statesOf(before)).toEqual({
      amine: 'missing',
      basma: 'missing',
      chaima: 'waiting',
      djamel: 'off',
    });
    const { body } = await present(ours.admin, [amine, basma, djamel, amine]).expect(200);
    expect(body).toEqual({ marked: [amine, basma, djamel], already: [], closed: [], own: [] });
    const after = await roll(ours.admin);
    expect(after.totals).toEqual({ expected: 3, present: 2, late: 1, missing: 0 });
    expect(statesOf(after)).toMatchObject({ amine: 'present', basma: 'late', djamel: 'off' });
    expect(after.people.find(({ id }) => id === djamel)?.arrivedAt).not.toBeNull();
    expect(after.groups).toEqual([
      expect.objectContaining({ id: ours.groupId, name: '1A', expected: 3, present: 2, late: 1 }),
      expect.objectContaining({ id: null, name: null, expected: 0, branchName: 'One' }),
    ]);
    // An ordinary manual event: with its author, sealed, and the day calculated.
    const [event] = await arrivals(ours, amine);
    expect(event).toMatchObject({ type: 'check_in', source: 'manual', reason: 'Roll call' });
    expect(event.createdByUserId).not.toBeNull();
    expect(await prisma.attendanceLedger.count({ where: { eventId: event.id } })).toBe(1);
    const session = await prisma.attendanceSession.findFirstOrThrow({ where: { employeeId: amine } });
    expect(session.checkInAt).toEqual(event.occurredAt);

    const one = await roll(ours.admin, `?departmentId=${ours.groupId}`);
    expect(one.people.map(({ id }) => id).sort()).toEqual([amine, basma, chaima].sort());
    await prisma.employee.update({ where: { id: chaima }, data: { status: 'inactive' } });
    expect((await roll(ours.admin)).totals.expected).toBe(2);
    await present(ours.admin, [chaima]).expect(400);
  });

  it('tells an administrator what is left to set up', async () => {
    const ours = await school();
    const setup = (as: Headers) => http().get('/api/organizations/setup').set(as);
    const expected = { places: 2, groups: 1, people: 4, scheduled: 3, shifts: 3, arrived: false };
    expect((await setup(ours.admin).expect(200)).body).toEqual(expected);
    // A finished schedule no longer counts, and neither does somebody who left.
    const { amine, basma } = ours.people;
    await prisma.shiftAssignment.updateMany({
      where: { employeeId: amine },
      data: { effectiveTo: new Date(addRotaDays(localDay(), -1)) },
    });
    await prisma.employee.update({ where: { id: basma }, data: { status: 'inactive' } });
    await present(ours.admin, [ours.people.djamel]).expect(200);
    expect((await setup(ours.admin).expect(200)).body).toEqual({
      ...expected,
      people: 3,
      scheduled: 1,
      arrived: true,
    });
    for (const as of [ours.hr, ours.elsewhere, ours.accountant, ours.employee]) {
      await setup(as).expect(403);
    }
  });

  it('leaves the caller out: nobody marks or excuses themselves', async () => {
    const ours = await school();
    const other = ours.people.amine;
    for (const name of ['branch_manager', 'hr_manager']) {
      const own = await ours.person(name, ours.allDayId, ours.groupId);
      const self = await ours.account(name, { branchId: ours.branchId, employeeId: own });
      await note(self, own).expect(403);
      await http()
        .post('/api/attendance/events')
        .set(self)
        .send({ employeeId: own, type: 'check_in' })
        .expect(403);
      const { body } = await present(self, [own]).expect(200);
      expect(body).toEqual({ marked: [], already: [], closed: [], own: [own] });
      expect(await arrivals(ours, own)).toHaveLength(0);
      await note(self, other).expect(200);
    }
    // A small company may have nobody above its administrator.
    const alone = await ours.person('alone', ours.allDayId, ours.groupId);
    const boss = await ours.account('super_admin', { employeeId: alone });
    const { body } = await present(boss, [alone]).expect(200);
    expect(body.marked).toEqual([alone]);
  });

  it('writes one arrival when two people call the roll together', async () => {
    const ours = await school();
    const ids = [ours.people.amine, ours.people.basma];
    for (let index = 0; index < 6; index += 1) {
      ids.push(await ours.person(`student ${index}`, ours.allDayId, ours.groupId));
    }
    const answers = await Promise.all([
      present(ours.admin, ids),
      present(ours.hr, [...ids].reverse()),
      present(ours.admin, ids),
    ]);
    const results = answers.map(({ body }) => body as MarkPresentResult);
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(results.flatMap(({ marked }) => marked).sort()).toEqual([...ids].sort());
    expect(results.flatMap(({ already }) => already)).toHaveLength(ids.length * 2);
    const where = { organizationId: ours.organizationId };
    expect(await prisma.attendanceEvent.count({ where })).toBe(ids.length);
    expect(await prisma.attendanceLedger.count({ where })).toBe(ids.length);
  }, 30_000);

  it('gives the states of the presence timeline for a finished day', async () => {
    const ours = await school();
    const day = addRotaDays(localDay(), -3);
    const classic = await ours.newShift('Classic', 480, 960, 5);
    const night = await ours.newShift('Night', 1320, 360);
    const names = ['came', 'late', 'missing', 'away', 'left'] as const;
    const ids = {} as Record<(typeof names)[number] | 'night' | 'lastNight', string>;
    for (const name of names) ids[name] = await ours.person(name, classic.id);
    ids.night = await ours.person('night', night.id);
    ids.lastNight = await ours.person('lastNight', night.id);
    const punch = async (employeeId: string, ...events: ['check_in' | 'check_out', string][]) => {
      for (const [type, at] of events) {
        await prisma.attendanceEvent.create({
          data: {
            organizationId: ours.organizationId,
            branchId: ours.branchId,
            employeeId,
            type,
            occurredAt: new Date(at),
          },
        });
      }
    };
    const next = addRotaDays(day, 1);
    await punch(ids.came, ['check_in', `${day}T06:55:00Z`], ['check_out', `${day}T15:00:00Z`]);
    await punch(ids.late, ['check_in', `${day}T07:30:00Z`]);
    await punch(ids.left, ['check_in', `${day}T07:00:00Z`], ['check_out', `${day}T07:00:10Z`]);
    await punch(ids.night, ['check_in', `${day}T21:00:00Z`], ['check_out', `${next}T05:00:00Z`]);
    await punch(
      ids.lastNight,
      ['check_in', `${addRotaDays(day, -1)}T21:00:00Z`],
      ['check_out', `${day}T05:00:00Z`],
    );
    const { organizationId, branchId } = ours;
    const type = await prisma.leaveType.create({ data: { organizationId, code: 'annual', name: 'Leave' } });
    await prisma.leaveRequest.create({
      data: {
        organizationId,
        branchId,
        employeeId: ids.away,
        leaveTypeId: type.id,
        startDate: toDate(day),
        endDate: toDate(day),
        days: 1,
        reason: 'Test',
        status: 'approved',
        requestedByUserId: (await prisma.user.findFirstOrThrow({ where: { organizationId } })).id,
      },
    });

    /** The same reading of the timeline as the rules, written independently. */
    const compare = async () => {
      const called = await roll(ours.admin, `?date=${day}`);
      const { body } = await http()
        .get(`/api/attendance/presence?date=${day}`)
        .set(ours.admin)
        .expect(200);
      const expected = (body as PresenceTimeline).rows.map(({ employeeName, onLeave, shifts }) => {
        const shift = shifts.find(({ date }) => date === day);
        let state: RollCallState = onLeave ? 'on_leave' : 'off';
        if (shift?.checkInAt) state = shift.lateMinutes > 0 ? 'late' : 'present';
        else if (shift?.status === 'absent') state = 'missing';
        else if (shift) state = shift.status as 'off' | 'on_leave';
        return [employeeName, state];
      });
      expect(statesOf(called)).toEqual(Object.fromEntries(expected));
      expect(called.open).toBe(false);
      return called;
    };
    expect(statesOf(await compare())).toMatchObject({
      came: 'present',
      late: 'late',
      left: 'present',
      missing: 'missing',
      away: 'on_leave',
      night: 'present',
      lastNight: 'missing',
      djamel: 'off',
    });
    await prisma.publicHoliday.create({
      data: { organizationId, date: toDate(day), name: 'Test day' },
    });
    const holiday = await compare();
    expect(statesOf(holiday)).toMatchObject({ came: 'present', missing: 'off', away: 'off' });
    expect(holiday.totals.missing).toBe(0);
    await http()
      .get(`/api/roll-call?date=${addRotaDays(localDay(), 1)}`)
      .set(ours.admin)
      .expect(400);
  });

  it('keeps one editable note per missing person, without its text in the audit', async () => {
    const ours = await school();
    const { amine, chaima, djamel } = ours.people;
    const text = 'The parents called';
    await note(ours.elsewhere, amine).expect(403);
    await note(ours.admin, amine, { note: text }).expect(200);
    await note(ours.admin, amine, { note: text }).expect(200);
    const together = await Promise.all([
      note(ours.admin, amine, { reason: 'family' }),
      note(ours.hr, amine, { reason: 'transport' }),
    ]);
    expect(together.map(({ status }) => status)).toEqual([200, 200]);
    await note(ours.hr, amine, { reason: 'other', justified: false }).expect(200);
    const read = async () => (await roll(ours.admin)).people.find(({ id }) => id === amine);
    expect((await read())?.absence).toEqual({ reason: 'other', justified: false, note: null });
    const where = { organizationId: ours.organizationId };
    expect(await prisma.absenceNote.count({ where })).toBe(1);
    const audit = await prisma.auditLog.findMany({
      where: { ...where, entityType: 'absence_note' },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map(({ action }) => action)).toEqual([
      'absence.noted',
      'absence.changed',
      'absence.changed',
      'absence.changed',
    ]);
    expect(audit[0].after).toEqual({
      date: localDay(),
      reason: 'sick',
      justified: true,
      hasNote: true,
    });
    expect(JSON.stringify(audit)).not.toContain(text);

    // Not for somebody due later, not expected, or who came.
    await note(ours.admin, chaima).expect(409);
    await note(ours.admin, djamel).expect(409);
    await present(ours.admin, [amine]).expect(200);
    expect(await read()).toMatchObject({ state: 'present', absence: null });
    await note(ours.admin, amine).expect(409);
    await note(ours.admin, ours.people.basma, { date: addRotaDays(localDay(), 1) }).expect(400);
    await note(ours.admin, ours.people.basma, { note: 'x'.repeat(201) }).expect(400);
  });

  it('keeps other companies, other branches, accountants and employees out', async () => {
    const [ours, theirs] = [await school(), await school()];
    const { amine } = ours.people;
    for (const as of [ours.accountant, ours.employee]) {
      await http().get('/api/roll-call').set(as).expect(403);
      await present(as, [amine]).expect(403);
      await note(as, amine).expect(403);
      await http().get(`/api/roll-call/timetable?branchId=${ours.branchId}`).set(as).expect(403);
    }
    await http().get('/api/roll-call').expect(401);
    await http().get(`/api/roll-call?branchId=${ours.branchId}`).set(theirs.admin).expect(403);
    await http().get(`/api/roll-call?departmentId=${ours.groupId}`).set(theirs.admin).expect(404);
    await present(theirs.admin, [theirs.people.amine, amine]).expect(404);
    await note(theirs.admin, amine).expect(404);
    expect(await arrivals(theirs, theirs.people.amine)).toHaveLength(0);

    expect((await roll(ours.elsewhere)).people).toEqual([]);
    await http().get(`/api/roll-call?branchId=${ours.branchId}`).set(ours.elsewhere).expect(403);
    await http().get(`/api/roll-call?departmentId=${ours.groupId}`).set(ours.elsewhere).expect(404);
    await present(ours.elsewhere, [amine]).expect(403);
    const plan = { branchId: ours.branchId, shiftId: ours.allDayId };
    for (const [as, status] of [[ours.elsewhere, 403], [theirs.admin, 404]] as const) {
      await http().post('/api/roll-call/timetable').set(as).send(plan).expect(status);
    }
    expect(await arrivals(ours, amine)).toHaveLength(0);
  });

  it('expects a whole school once its hours are given, beyond 500 people', async () => {
    const ours = await school();
    const many = 510;
    await prisma.employee.createMany({
      data: Array.from({ length: many }, (_, index) => ({
        organizationId: ours.organizationId,
        branchId: ours.branchId,
        departmentId: ours.groupId,
        employeeNumber: `S${index}`,
        fullName: `Student ${index}`,
        startDate: SINCE.effectiveFrom,
      })),
    });
    expect((await roll(ours.admin)).totals.expected).toBe(3);
    const path = '/api/roll-call/timetable';
    const { body } = await http().get(`${path}?branchId=${ours.branchId}`).set(ours.admin).expect(200);
    expect(body.unplanned).toEqual(
      expect.arrayContaining([
        { groupId: ours.groupId, people: many },
        { groupId: null, people: 1 },
      ]),
    );
    const apply = () =>
      http()
        .post(path)
        .set(ours.admin)
        .send({ branchId: ours.branchId, shiftId: ours.allDayId, departmentId: ours.groupId })
        .expect(201);
    const [first, second] = await Promise.all([apply(), apply()]);
    expect([first.body.assigned, second.body.assigned].sort()).toEqual([0, many]);
    const { totals, people } = await roll(ours.admin);
    expect(people).toHaveLength(many + 4);
    expect(totals).toMatchObject({ expected: many + 3, missing: many + 2 });
  }, 30_000);

  it('lets administrators change the kind of their own organization', async () => {
    const [ours, theirs] = [await school(), await school()];
    for (const as of [ours.hr, ours.accountant, ours.elsewhere, ours.employee]) {
      await setKind(as, 'school').expect(403);
    }
    await setKind(ours.admin, 'hospital').expect(400);
    expect((await setKind(ours.admin, 'school').expect(200)).body).toEqual({ kind: 'school' });
    await setKind(ours.admin, 'school').expect(200);
    const { body } = await http().get('/api/auth/me').set(ours.admin).expect(200);
    expect(body.organizationKind).toBe('school');
    const kinds = await prisma.organization.findMany({
      where: { id: { in: [ours.organizationId, theirs.organizationId] } },
      select: { id: true, kind: true },
    });
    expect(kinds.find(({ id }) => id === theirs.organizationId)?.kind).toBe('company');
    const audit = await prisma.auditLog.findMany({
      where: { organizationId: ours.organizationId, action: 'organization.kind_changed' },
    });
    expect(audit.map(({ before, after }) => [before, after])).toEqual([
      [{ kind: 'company' }, { kind: 'school' }],
    ]);
  });
});
