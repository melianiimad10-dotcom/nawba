import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { PresenceTimeline } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const run = randomUUID().slice(0, 8);
const DAY = '2026-12-22';
const TEAM = 200;

interface Site {
  organizationId: string;
  main: string;
  annex: string;
}

/**
 * Presence timeline against a real PostgreSQL database. Recorded events cannot
 * be deleted, so every run works in two new organizations.
 */
describe('Presence timeline integration', () => {
  let app: INestApplication;
  let db: PrismaService;
  let home: Site;
  let other: Site;
  let night = '';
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
    await populate();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  async function createSite(label: string): Promise<Site> {
    const { id, branches } = await db.organization.create({
      data: {
        name: `${label} ${run}`,
        branches: { create: [{ name: 'Annex' }, { name: 'Main' }] },
      },
      include: { branches: { orderBy: { name: 'asc' } } },
    });
    return { organizationId: id, annex: branches[0].id, main: branches[1].id };
  }

  async function hire(
    { organizationId }: Site,
    branchId: string,
    label: string,
    [startMinute, endMinute]: [number, number],
  ) {
    const from = new Date('2026-01-01');
    const scope = { organizationId, branchId };
    const { id: shiftId } = await db.shift.create({
      data: {
        ...scope,
        name: label,
        startMinute,
        endMinute,
        workingDays: [1, 2, 3, 4, 5, 6, 7],
        effectiveFrom: from,
      },
    });
    const { id: employeeId } = await db.employee.create({
      data: {
        ...scope,
        employeeNumber: `${label}-${run}`,
        fullName: `Test ${label}`,
        startDate: from,
      },
    });
    await db.shiftAssignment.create({
      data: { ...scope, employeeId, shiftId, effectiveFrom: from },
    });
    return { ...scope, employeeId, shiftId };
  }

  async function signIn(name: string, role: string, site: Site, link: object = {}) {
    const { organizationId } = site;
    const { id: sub } = await db.user.create({
      data: {
        organizationId,
        email: `${name}-${run}@example.test`,
        fullName: `Test ${name}`,
        passwordHash: 'unused',
        ...link,
      },
    });
    const { id: roleId } = await db.role.create({
      data: { organizationId, name: role },
    });
    await db.userRole.create({ data: { userId: sub, roleId, organizationId } });
    tokens[name] = await app
      .get(JwtService)
      .signAsync({ sub, organizationId, roles: [role], tokenVersion: 0 });
  }

  /** 200 people in the main branch, one night worker in the annex. */
  async function populate() {
    home = await createSite('Presence');
    other = await createSite('Other');
    const first = await hire(home, home.main, 'DAY', [480, 1020]);
    const { organizationId, branchId, shiftId } = first;
    const scope = { organizationId, branchId };
    const team = Array.from({ length: TEAM - 1 }, (_, index) => ({
      ...scope,
      id: randomUUID(),
      employeeNumber: `T${index}-${run}`,
      fullName: `Test team ${index}`,
      startDate: new Date('2026-01-01'),
    }));
    await db.employee.createMany({ data: team });
    await db.shiftAssignment.createMany({
      data: team.map(({ id }) => ({
        ...scope,
        employeeId: id,
        shiftId,
        effectiveFrom: new Date('2026-01-01'),
      })),
    });
    const guard = await hire(home, home.annex, 'NIGHT', [1320, 360]);
    night = guard.employeeId;
    await db.attendanceEvent.createMany({
      data: [
        ...[first.employeeId, ...team.map(({ id }) => id)].map((employeeId) => ({
          ...scope,
          employeeId,
          type: 'check_in' as const,
          source: 'rfid' as const,
          occurredAt: new Date(`${DAY}T07:05:00Z`),
        })),
        {
          organizationId,
          branchId: home.annex,
          employeeId: night,
          type: 'check_in',
          source: 'qr',
          occurredAt: new Date('2026-12-21T21:01:00Z'),
        },
      ],
    });
    await hire(other, other.main, 'FOREIGN', [480, 1020]);
    await signIn('admin', 'company_admin', home);
    await signIn('manager', 'branch_manager', home, { branchId: home.main });
    await signIn('worker', 'employee', home, { employeeId: night });
    await signIn('outsider', 'company_admin', other);
  }

  const read = (as: string, query = '') =>
    request(app.getHttpServer())
      .get(`/api/attendance/presence?date=${DAY}${query}`)
      .set('Authorization', `Bearer ${tokens[as]}`);
  const view = async (as: string, query = '') =>
    (await read(as, query).expect(200)).body as PresenceTimeline;

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/attendance/presence').expect(401);
  });

  it('returns the whole organization, night shift of the day before included', async () => {
    const { rows, truncated } = await view('admin');
    expect({ count: rows.length, truncated }).toEqual({ count: TEAM + 1, truncated: false });
    const guard = rows.find(({ employeeId }) => employeeId === night);
    expect(guard?.shifts.map(({ date, status }) => [date, status])).toEqual([
      ['2026-12-21', 'missing_checkout'],
      [DAY, 'absent'],
    ]);
    expect(guard?.events[0]).toMatchObject({ type: 'check_in', source: 'qr' });
  });

  it('keeps a branch manager in the branch', async () => {
    const { rows } = await view('manager');
    expect(new Set(rows.map(({ branchId }) => branchId))).toEqual(new Set([home.main]));
    await read('manager', `&branchId=${home.annex}`).expect(403);
  });

  it('shows an employee only their own row', async () => {
    const { rows } = await view('worker');
    expect(rows.map(({ employeeId }) => employeeId)).toEqual([night]);
  });

  it('never crosses organizations', async () => {
    const { rows } = await view('outsider');
    expect(rows.map(({ employeeName }) => employeeName)).toEqual(['Test FOREIGN']);
    await read('outsider', `&branchId=${home.main}`).expect(403);
  });

  it('refuses a malformed or impossible day', async () => {
    const get = (date: string) =>
      request(app.getHttpServer())
        .get(`/api/attendance/presence?date=${date}`)
        .set('Authorization', `Bearer ${tokens.admin}`);
    await get('yesterday').expect(400);
    await get('2026-02-30').expect(400);
  });
});
