import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { AuditLogDto, PagedResult } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { RemindersService } from '../src/notifications/reminders.service';
import { PrismaService } from '../src/prisma/prisma.service';

const TIMEZONE = 'Africa/Algiers';
const DAY = '2026-03-10';
const SINCE = { effectiveFrom: new Date('2026-01-01') };
const SEALED = ['audit_logs', 'attendance_ledger', 'attendance_events'];
const at = (time: string, date = DAY) => new Date(`${date}T${time}:00.000Z`);

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Reminders and action log against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let reminders: RemindersService;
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
    reminders = app.get(RemindersService);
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
      await prisma.notification.deleteMany({ where });
      await prisma.hrRecord.deleteMany({ where });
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

  /** One branch, a day shift of 08:00 to 17:00 (16:00Z), and three people who came. */
  async function company() {
    const { id: organizationId } = await prisma.organization.create({
      data: { name: 'Reminders test', timezone: TIMEZONE },
    });
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({ data: { organizationId, name: 'One' } });
    const scope = { organizationId, branchId: branch.id };
    const shift = await prisma.shift.create({
      data: { ...scope, ...SINCE, name: 'Day', startMinute: 480, endMinute: 1020, workingDays: [1, 2, 3, 4, 5, 6, 7] },
    });
    const person = async (fullName: string) => {
      const { id: employeeId } = await prisma.employee.create({
        data: { ...scope, employeeNumber: fullName, fullName, startDate: SINCE.effectiveFrom },
      });
      await prisma.shiftAssignment.create({
        data: { ...scope, ...SINCE, employeeId, shiftId: shift.id },
      });
      return employeeId;
    };
    const punch = (employeeId: string, type: 'check_in' | 'check_out', occurredAt: Date) =>
      prisma.attendanceEvent.create({
        data: { ...scope, employeeId, type, source: 'web', occurredAt },
      });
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
          email: `remind-${randomUUID()}@example.test`,
          passwordHash: 'x',
          fullName: `${name} account`,
          userRoles: { create: { roleId: role.id, organizationId } },
        },
      });
      const token = await app.get(JwtService, { strict: false }).signAsync({ sub: user.id });
      return { id: user.id, headers: { Authorization: `Bearer ${token}` } };
    };
    const [forgot, left, absent] = [await person('forgot'), await person('left'), await person('absent')];
    await punch(forgot, 'check_in', at('07:00'));
    await punch(left, 'check_in', at('07:00'));
    await punch(left, 'check_out', at('16:00'));
    const linked = await account('employee', { branchId: branch.id, employeeId: forgot });
    const admin = await account('company_admin');
    const remind = (now: Date) => reminders.remind({ id: organizationId, timezone: TIMEZONE }, now);
    const received = async (userId: string) =>
      (await prisma.notification.findMany({ where: { userId }, orderBy: { kind: 'asc' } })).map(
        ({ kind, data }) => ({ kind, data }),
      );
    return { organizationId, branch, person, punch, account, forgot, absent, linked, admin, remind, received };
  }

  it('reports a forgotten exit once, when it can no longer be punched', async () => {
    const ours = await company();
    // Still possible until four hours after the end.
    expect(await ours.remind(at('19:59'))).toBe(0);
    expect(await ours.remind(at('20:01'))).toBe(2);
    expect(await ours.received(ours.linked.id)).toEqual([
      { kind: 'attendance.missing_checkout', data: { date: DAY } },
    ]);
    // Nobody manages the branch, so the administrator gets the figure.
    expect(await ours.received(ours.admin.id)).toEqual([
      { kind: 'attendance.missing_checkouts', data: { date: DAY, count: 1, branchName: 'One' } },
    ]);
    const passes = await Promise.all([ours.remind(at('20:11')), ours.remind(at('20:11'))]);
    expect(passes).toEqual([0, 0]);
  });

  it('tells the manager of the branch rather than the administrator', async () => {
    const ours = await company();
    const manager = await ours.account('branch_manager', { branchId: ours.branch.id });
    const stranger = await company();
    await ours.remind(at('20:01'));
    expect(await ours.received(manager.id)).toHaveLength(1);
    expect(await ours.received(ours.admin.id)).toEqual([]);
    expect(await stranger.received(stranger.admin.id)).toEqual([]);
  });

  it('stays silent once the exit was added by a correction', async () => {
    const ours = await company();
    await ours.punch(ours.forgot, 'check_out', at('16:05'));
    expect(await ours.remind(at('20:01'))).toBe(0);
  });

  it('announces open contracts and documents a month ahead, again if the date moves', async () => {
    const ours = await company();
    const hr = await ours.account('hr_manager');
    const record = (title: string, due: string, more: object = {}) =>
      prisma.hrRecord.create({
        data: {
          organizationId: ours.organizationId,
          employeeId: ours.absent,
          kind: 'contract',
          title,
          detail: 'x',
          stage: 'signed',
          start: SINCE.effectiveFrom,
          due: new Date(due),
          notes: '',
          steps: [],
          ...more,
        },
      });
    const soon = await record('Soon', '2026-04-09');
    await record('Card', '2026-03-05', { kind: 'document', stage: 'verified' });
    await record('Far', '2026-04-10');
    await record('Ended', '2026-03-20', { stage: 'ended' });
    await record('Filed', '2026-03-20', { archived: true });
    await record('Course', '2026-03-20', { kind: 'training', stage: 'planned' });
    // Two readers, two items. In the morning no exit is missing yet.
    expect(await ours.remind(at('09:00'))).toBe(4);
    const titles = async () =>
      (await ours.received(hr.id)).map(({ data }) => (data as { title: string }).title).sort();
    expect(await titles()).toEqual(['Card', 'Soon']);
    await prisma.hrRecord.update({ where: { id: soon.id }, data: { due: new Date('2026-04-01') } });
    expect(await ours.remind(at('09:10'))).toBe(2);
    expect(await ours.received(ours.linked.id)).toEqual([]);
  });

  it('shows the action log to administrators of the organization only', async () => {
    const ours = await company();
    const theirs = await company();
    const http = () => request(app.getHttpServer());
    const log = async (query = '') =>
      (await http().get(`/api/audit-logs${query}`).set(ours.admin.headers).expect(200))
        .body as PagedResult<AuditLogDto>;
    const rename = (who: typeof ours, name: string) =>
      http().patch(`/api/branches/${who.branch.id}`).set(who.admin.headers).send({ name }).expect(200);
    await rename(ours, 'Renamed');
    await rename(theirs, 'Elsewhere');
    const { items, total } = await log();
    expect(total).toBe(1);
    expect(items[0]).toMatchObject({
      action: 'branch.updated',
      actorName: 'company_admin account',
      subject: 'Renamed',
      before: { name: 'One' },
      after: { name: 'Renamed' },
    });
    expect((await log('?area=branch')).total).toBe(1);
    expect((await log('?area=account')).total).toBe(0);
    expect((await log('?to=2026-01-01')).total).toBe(0);
    await http().get('/api/audit-logs?area=other').set(ours.admin.headers).expect(400);
    const hr = await ours.account('hr_manager');
    for (const { headers } of [hr, ours.linked]) {
      await http().get('/api/audit-logs').set(headers).expect(403);
    }
    await http().get('/api/audit-logs').expect(401);
  });
});
