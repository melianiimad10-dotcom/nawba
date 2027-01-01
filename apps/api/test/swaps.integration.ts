import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  addRotaDays,
  rotaWeekday,
  type SwapColleagueDto,
  type SwapDto,
  type SwapPreviewDto,
} from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { findShiftAssignment } from '../src/attendance/attendance.records';
import { PrismaService } from '../src/prisma/prisma.service';

const toDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
/** A Sunday, one to two weeks from now: the working week starts there. */
const sunday = (() => {
  const today = new Date().toISOString().slice(0, 10);
  return addRotaDays(today, 14 - (rotaWeekday(today) % 7));
})();
const dayOf = (offset: number) => addRotaDays(sunday, offset);

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Shift swaps against PostgreSQL', () => {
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
      // The audit log refuses deletions: one transaction restores the protection.
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER');
        await tx.auditLog.deleteMany({ where });
        await tx.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER');
      });
      await prisma.notification.deleteMany({ where });
      await prisma.shiftSwap.deleteMany({ where });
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
  type Headers = { Authorization: string };

  /** Amina works mornings, Bilal evenings. Carim manages and works there too. */
  function accountFactory(organizationId: string) {
    const roles = new Map<string, string>();
    const account = async (
      name: string,
      more: { branchId?: string; employeeId?: string },
    ): Promise<Headers> => {
      const roleId = roles.get(name) ?? (await prisma.role.create({ data: { organizationId, name } })).id;
      roles.set(name, roleId);
      const user = await prisma.user.create({
        data: {
          organizationId,
          ...more,
          email: `swap-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName: name,
          userRoles: { create: { roleId, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
      return { Authorization: `Bearer ${token}` };
    };
    return account;
  }

  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Swap test', timezone: 'Africa/Algiers' },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const other = await prisma.branch.create({ data: { organizationId, name: 'Two' } });
    const scope = { organizationId, branchId: branch.id };
    const account = accountFactory(organizationId);
    const shift = async (name: string, startMinute: number, endMinute: number) =>
      prisma.shift.create({
        data: {
          ...scope,
          name,
          startMinute,
          endMinute,
          workingDays: [7, 1, 2, 3, 4],
          effectiveFrom: toDate('2025-01-01'),
        },
      });
    const shifts = {
      morning: await shift('Morning', 480, 960),
      evening: await shift('Evening', 840, 1320),
      night: await shift('Night', 1320, 360),
    };
    const give = (employeeId: string, shiftId: string, from = '2025-01-01', to: string | null = null) =>
      prisma.shiftAssignment.create({
        data: {
          ...scope,
          employeeId,
          shiftId,
          effectiveFrom: toDate(from),
          effectiveTo: to ? toDate(to) : null,
        },
      });
    const person = async (fullName: string, role: string, shiftId: string, branchId = branch.id) => {
      const employee = await prisma.employee.create({
        data: {
          organizationId,
          branchId,
          fullName,
          employeeNumber: fullName,
          phone: '0000-private',
          startDate: toDate('2025-01-01'),
        },
      });
      await give(employee.id, shiftId);
      return { id: employee.id, headers: await account(role, { branchId, employeeId: employee.id }) };
    };
    return {
      ...scope,
      shifts,
      give,
      amina: await person('Amina', 'employee', shifts.morning.id),
      bilal: await person('Bilal', 'employee', shifts.evening.id),
      carim: await person('Carim', 'branch_manager', shifts.night.id),
      dalia: await person('Dalia', 'employee', shifts.evening.id, other.id),
      manager: await account('branch_manager', { branchId: branch.id }),
      elsewhere: await account('branch_manager', { branchId: other.id }),
      accountant: await account('accountant', {}),
      admin: await account('company_admin', {}),
    };
  }
  type Company = Awaited<ReturnType<typeof company>>;

  const body = (colleagueId: string, from = dayOf(0), to = dayOf(4)) => ({
    colleagueId,
    from,
    to,
    reason: 'Exam that week',
  });
  const post = (path: string, headers: Headers, data: object = {}) =>
    http().post(`/api/swaps${path}`).set(headers).send(data);

  async function ask(ours: Company, from = dayOf(0), to = dayOf(4)): Promise<string> {
    const sent = body(ours.bilal.id, from, to);
    const response = await post('', ours.amina.headers, sent).expect(201);
    return (response.body as SwapDto).id;
  }
  async function agreed(ours: Company, from?: string, to?: string): Promise<string> {
    const id = await ask(ours, from, to);
    await post(`/${id}/answer`, ours.bilal.headers, { answer: 'accepted' }).expect(200);
    return id;
  }
  /** What attendance uses, day by day. */
  const resolved = (employeeId: string, first: number, last: number) =>
    Promise.all(
      Array.from({ length: last - first + 1 }, async (_, index) => {
        const found = await findShiftAssignment(prisma, employeeId, dayOf(first + index));
        return found?.shift.name;
      }),
    );
  async function leaveOn(ours: Company, employeeId: string, date: string, status: 'pending' | 'approved') {
    const { organizationId, branchId } = ours;
    const type = await prisma.leaveType.create({
      data: { organizationId, code: 'annual', name: 'Annual' },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { employeeId } });
    return prisma.leaveRequest.create({
      data: {
        organizationId,
        branchId,
        employeeId,
        leaveTypeId: type.id,
        startDate: toDate(date),
        endDate: toDate(date),
        days: 1,
        reason: 'Family',
        status,
        requestedByUserId: user.id,
      },
    });
  }
  const approve = (id: string, headers: Headers) =>
    post(`/${id}/decision`, headers, { decision: 'approved' });

  it('goes from the request to attendance', async () => {
    const ours = await company();
    // Amina's shift changes on Tuesday, inside the period.
    await ours.give(ours.amina.id, ours.shifts.night.id, dayOf(2));

    const query = `/api/swaps/colleagues?from=${dayOf(0)}&to=${dayOf(1)}`;
    const found = await http().get(query).set(ours.amina.headers).expect(200);
    expect((found.body as SwapColleagueDto[]).map(({ name }) => name)).toEqual(['Bilal', 'Carim']);
    expect(Object.keys(found.body[0])).toEqual(['id', 'name', 'days']);
    expect(found.body[0].days[0]).toEqual({ date: dayOf(0), shiftName: 'Evening' });

    const { reason: _reason, ...asked } = body(ours.bilal.id);
    const preview = (await post('/preview', ours.amina.headers, asked).expect(200)).body as SwapPreviewDto;
    expect(preview.problems).toEqual([]);
    expect(await prisma.shiftSwap.count({ where: { branchId: ours.branchId } })).toBe(0);

    const id = await ask(ours);
    await approve(id, ours.manager).expect(409);
    const accepted = await post(`/${id}/answer`, ours.bilal.headers, { answer: 'accepted' });
    expect(accepted.body).toMatchObject({ status: 'waiting_manager', mySide: 'colleague' });
    const { body: waiting } = await http().get('/api/swaps').set(ours.manager).expect(200);
    expect(waiting).toMatchObject([{ id, canDecide: true, problems: [] }]);

    const done = await approve(id, ours.manager).expect(200);
    expect(done.body).toMatchObject({ status: 'approved', canDecide: false });
    const [m, e, n] = ['Morning', 'Evening', 'Night'];
    expect(await resolved(ours.amina.id, -1, 6)).toEqual([m, e, e, e, e, e, n, n]);
    expect(await resolved(ours.bilal.id, -1, 6)).toEqual([e, m, m, n, n, n, e, e]);

    // The days shown stay those of the agreement.
    const [kept] = (await http().get('/api/swaps').set(ours.amina.headers)).body as SwapDto[];
    expect(kept.days[0].requester?.name).toBe('Morning');
    const audit = await prisma.auditLog.findMany({ where: { entityId: id } });
    expect(audit.map(({ action }) => action).sort()).toEqual(['swap.approved', 'swap.requested']);
    const notices = await prisma.notification.findMany({
      where: { organizationId: ours.organizationId },
    });
    expect(
      notices
        .map(({ kind }) => kind.replace('swap.', ''))
        .sort()
        .join(' '),
    ).toBe('accepted approved approved requested waiting_manager waiting_manager');
  });

  it('writes the exchange once when two managers approve together', async () => {
    const ours = await company();
    const id = await agreed(ours);
    const answers = await Promise.all([approve(id, ours.manager), approve(id, ours.admin)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const rows = { effectiveFrom: toDate(dayOf(0)), branchId: ours.branchId };
    expect(await prisma.shiftAssignment.count({ where: rows })).toBe(2);
    expect(await prisma.auditLog.count({ where: { entityId: id, action: 'swap.approved' } })).toBe(1);
  });

  it('never both cancels and approves', async () => {
    const ours = await company();
    const id = await agreed(ours);
    const answers = await Promise.all([approve(id, ours.manager), post(`/${id}/cancel`, ours.amina.headers)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { status } = await prisma.shiftSwap.findUniqueOrThrow({ where: { id } });
    const written = await prisma.shiftAssignment.count({
      where: { branchId: ours.branchId, effectiveFrom: toDate(dayOf(0)) },
    });
    expect([status, written]).toEqual(answers[0].status === 200 ? ['approved', 2] : ['cancelled', 0]);
  });

  it('keeps everyone else out', async () => {
    const [ours, theirs] = [await company(), await company()];
    const id = await agreed(ours);
    for (const headers of [ours.elsewhere, theirs.admin, theirs.manager]) {
      await approve(id, headers).expect(404);
      expect((await http().get('/api/swaps').set(headers).expect(200)).body).toEqual([]);
    }
    for (const headers of [ours.amina.headers, ours.bilal.headers, ours.accountant]) {
      await approve(id, headers).expect(403);
    }
    expect((await http().get('/api/swaps').set(ours.accountant)).body).toEqual([]);
    await post(`/${id}/cancel`, ours.bilal.headers).expect(403);
    await post(`/${id}/cancel`, ours.dalia.headers).expect(404);
    await post(`/${id}/answer`, ours.amina.headers, { answer: 'accepted' }).expect(403);
    for (const colleague of [ours.dalia, theirs.bilal, ours.amina]) {
      await post('', ours.amina.headers, body(colleague.id)).expect(404);
    }
    await post('', ours.manager, body(ours.bilal.id)).expect(403);
    const { status } = await prisma.shiftSwap.findUniqueOrThrow({ where: { id } });
    expect(status).toBe('waiting_manager');
  });

  it('refuses a manager who takes part, on either side', async () => {
    const ours = await company();
    const sent = body(ours.carim.id);
    const { id } = (await post('', ours.amina.headers, sent).expect(201)).body as SwapDto;
    await post(`/${id}/answer`, ours.carim.headers, { answer: 'accepted' }).expect(200);
    await approve(id, ours.carim.headers).expect(403);
    const [seen] = (await http().get('/api/swaps').set(ours.carim.headers)).body as SwapDto[];
    expect(seen).toMatchObject({ id, canDecide: false });
    await post(`/${id}/decision`, ours.admin, { decision: 'rejected', note: 'Inventory' }).expect(200);
    const [closed] = (await http().get('/api/swaps').set(ours.amina.headers)).body as SwapDto[];
    expect(closed).toMatchObject({ status: 'rejected', decisionNote: 'Inventory' });
    expect(await resolved(ours.amina.id, 0, 0)).toEqual(['Morning']);

    const own = (await post('', ours.carim.headers, body(ours.amina.id)).expect(201)).body as SwapDto;
    await post(`/${own.id}/answer`, ours.amina.headers, { answer: 'accepted' }).expect(200);
    await approve(own.id, ours.carim.headers).expect(403);
  });

  it('checks again at approval: new leave, new shift, departure', async () => {
    const ours = await company();
    const id = await agreed(ours);
    const leave = await leaveOn(ours, ours.bilal.id, dayOf(1), 'approved');
    await approve(id, ours.manager).expect(409);
    const problems = async (headers: Headers) =>
      ((await http().get('/api/swaps').set(headers)).body as SwapDto[])[0].problems;
    expect(await problems(ours.manager)).toEqual([{ kind: 'leave', side: 'colleague', date: dayOf(1) }]);
    // Amina is not told that Bilal is on leave.
    expect(await problems(ours.amina.headers)).toEqual([{ kind: 'other', side: 'colleague', date: null }]);
    await prisma.leaveRequest.delete({ where: { id: leave.id } });

    const added = await ours.give(ours.bilal.id, ours.shifts.night.id, dayOf(3));
    await approve(id, ours.manager).expect(409);
    expect((await problems(ours.manager))[0].kind).toBe('changed');
    await prisma.shiftAssignment.delete({ where: { id: added.id } });

    const leaver = { where: { id: ours.bilal.id } };
    await prisma.employee.update({ ...leaver, data: { status: 'inactive' } });
    await approve(id, ours.manager).expect(409);
    await prisma.employee.update({ ...leaver, data: { status: 'active' } });
    expect((await prisma.shiftSwap.findUniqueOrThrow({ where: { id } })).status).toBe('waiting_manager');
    await approve(id, ours.manager).expect(200);
  });

  it('waits for a leave decision that is being saved', async () => {
    const ours = await company();
    const id = await agreed(ours);
    const leave = await leaveOn(ours, ours.amina.id, dayOf(0), 'pending');
    let decision: Promise<number> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.leaveRequest.update({ where: { id: leave.id }, data: { status: 'approved' } });
      decision = approve(id, ours.manager).then(({ status }) => status);
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    expect(await decision).toBe(409);
  });

  it('refuses at request time what a rule forbids', async () => {
    const ours = await company();
    // One Monday against a night worker: no rest before Tuesday morning.
    const nights = body(ours.carim.id, dayOf(1), dayOf(1));
    const { reason: _reason, ...asked } = nights;
    const { problems } = (await post('/preview', ours.amina.headers, asked).expect(200))
      .body as SwapPreviewDto;
    expect(problems).toEqual([
      { kind: 'rest', side: 'requester', date: dayOf(2) },
      { kind: 'other', side: 'colleague', date: null },
    ]);
    await post('', ours.amina.headers, nights).expect(409);
    const today = new Date().toISOString().slice(0, 10);
    await post('', ours.amina.headers, body(ours.bilal.id, addRotaDays(today, -1), today)).expect(400);
    await post('', ours.amina.headers, body(ours.bilal.id, dayOf(0), dayOf(7))).expect(400);
    const twice = await Promise.all([1, 2].map(() => post('', ours.amina.headers, body(ours.bilal.id))));
    expect(twice.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('lets the colleague decline and the requester cancel, once', async () => {
    const ours = await company();
    const first = await ask(ours);
    await post(`/${first}/answer`, ours.bilal.headers, { answer: 'declined' }).expect(200);
    await post(`/${first}/answer`, ours.bilal.headers, { answer: 'accepted' }).expect(409);
    await post(`/${first}/cancel`, ours.amina.headers).expect(409);
    const second = await ask(ours);
    await post(`/${second}/cancel`, ours.amina.headers).expect(200);
    await post(`/${second}/answer`, ours.bilal.headers, { answer: 'accepted' }).expect(409);
  });
});
