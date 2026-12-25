import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import type { LedgerProof, LedgerReceipt } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  buildLedgerPayload,
  GENESIS_HASH,
  ledgerEntryHash,
} from '../src/ledger/ledger.format';
import { PrismaService } from '../src/prisma/prisma.service';
import { bypassLedgerTriggers } from './ledger-tampering';

const RECORDED = '2026-12-20T07:02:00.000Z';
const FALSIFIED = '2026-12-20T07:45:00.000Z';
const TIME_CHANGE = {
  field: 'occurredAt',
  recorded: RECORDED,
  current: FALSIFIED,
};

/**
 * Plays a database owner who bypasses the triggers, on organizations created
 * here and removed at the end. Needs DEMO_DATABASE_URL (migrated and seeded).
 */
describe('Attendance ledger against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const organizationIds: string[] = [];

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
  }, 60_000);

  afterAll(async () => {
    if (prisma) await removeOrganizations();
    await app?.close();
  }, 60_000);

  const bypassTriggers = (...statements: Prisma.Sql[]) =>
    bypassLedgerTriggers(prisma, statements);

  async function removeOrganizations() {
    const inOrganizations = { organizationId: { in: organizationIds } };
    const ids = organizationIds.map((id) => Prisma.sql`${id}::uuid`);
    if (ids.length === 0) return;
    await bypassTriggers(
      Prisma.sql`DELETE FROM attendance_ledger WHERE organization_id IN (${Prisma.join(ids)})`,
      Prisma.sql`DELETE FROM attendance_events WHERE "organizationId" IN (${Prisma.join(ids)})`,
    );
    await prisma.user.deleteMany({ where: inOrganizations });
    await prisma.role.deleteMany({ where: inOrganizations });
    await prisma.employee.deleteMany({ where: inOrganizations });
    await prisma.branch.deleteMany({ where: inOrganizations });
    await prisma.organization.deleteMany({
      where: { id: { in: organizationIds } },
    });
  }

  async function createAccount(
    organizationId: string,
    role: string,
    employeeId?: string,
  ): Promise<string> {
    const { id: roleId } = await prisma.role.upsert({
      where: { organizationId_name: { organizationId, name: role } },
      create: { organizationId, name: role },
      update: {},
    });
    const user = await prisma.user.create({
      data: {
        organizationId,
        employeeId,
        email: `ledger-${randomUUID()}@example.test`,
        passwordHash: randomBytes(24).toString('hex'),
        fullName: `Ledger ${role}`,
        userRoles: { create: { roleId, organizationId } },
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id });
    return `Bearer ${token}`;
  }

  /** One organization, one employee with three events, and two accounts. */
  async function createWorkplace() {
    const organization = await prisma.organization.create({
      data: { name: 'Ledger test' },
    });
    const organizationId = organization.id;
    organizationIds.push(organizationId);
    const branch = await prisma.branch.create({
      data: { organizationId, name: 'Test branch' },
    });
    const employee = await prisma.employee.create({
      data: {
        organizationId,
        branchId: branch.id,
        employeeNumber: 'T-1',
        fullName: 'Test Employee',
        startDate: new Date('2026-01-01'),
      },
    });
    const base = {
      organizationId,
      branchId: branch.id,
      employeeId: employee.id,
    };
    const eventIds: string[] = [];
    for (const [type, occurredAt] of [
      ['check_in', RECORDED],
      ['check_out', '2026-12-20T16:00:00.000Z'],
      ['check_in', '2026-12-21T07:00:00.000Z'],
    ] as const) {
      const event = await prisma.attendanceEvent.create({
        data: { ...base, type, occurredAt: new Date(occurredAt) },
      });
      eventIds.push(event.id);
    }
    const [admin, worker] = await Promise.all([
      createAccount(organizationId, 'company_admin'),
      createAccount(organizationId, 'employee', employee.id),
    ]);
    return { ...base, eventIds, admin, worker };
  }

  async function get(path: string, authorization: string, status = 200) {
    const response = await request(app.getHttpServer())
      .get(`/api/ledger/${path}`)
      .set('Authorization', authorization)
      .expect(status);
    return response.body;
  }

  async function check(receipt: LedgerReceipt, authorization: string) {
    const response = await request(app.getHttpServer())
      .post('/api/ledger/check')
      .set('Authorization', authorization)
      .send(receipt)
      .expect(200);
    return response.body;
  }

  /** The worker's receipt for the first event, issued before any attack. */
  async function firstReceipt(authorization: string): Promise<LedgerReceipt> {
    const { items } = await get('mine', authorization);
    return (items as LedgerProof[]).find(({ seq }) => seq === 1)!.receipt!;
  }

  async function issues(authorization: string) {
    const report = await get('verify', authorization);
    return report.issues.map((issue: { kind: string; seq: number | null }) => [
      issue.kind,
      issue.seq,
    ]);
  }

  const falsify = (eventId: string) =>
    Prisma.sql`UPDATE attendance_events SET occurred_at = ${FALSIFIED}::timestamp WHERE id = ${eventId}::uuid`;

  it('rebuilds the exact payload written by the SQL trigger', async () => {
    const { organizationId, branchId, employeeId, admin } =
      await createWorkplace();
    const samples = [
      { ms: '001', reason: null, deviceId: null },
      { ms: '120', reason: '', deviceId: '' },
      { ms: '999', reason: 'نسيت الهاتف — oublié 😀', deviceId: 'قارئ-1' },
      { ms: '000', reason: 'a\nb\r\nc\t\\ \'"', deviceId: 'e\u0301 \u00e9' },
    ];
    for (const [index, { ms, reason, deviceId }] of samples.entries()) {
      await prisma.attendanceEvent.create({
        data: {
          organizationId,
          branchId,
          employeeId,
          type: 'break_start',
          source: 'kiosk',
          occurredAt: new Date(`2026-02-2${index}T00:00:00.${ms}Z`),
          reason,
          deviceId,
          createdByUserId: null,
        },
      });
    }
    const [rows, events] = await Promise.all([
      prisma.attendanceLedger.findMany({ where: { organizationId } }),
      prisma.attendanceEvent.findMany({ where: { organizationId } }),
    ]);
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      const event = events.find(({ id }) => id === row.eventId)!;
      const payload = buildLedgerPayload(event, row.seq);
      expect(payload).toBe(row.payload);
      expect(ledgerEntryHash(row.prevHash, payload)).toBe(row.hash);
    }
    expect((await get('verify', admin)).ok).toBe(true);
  });

  it('matches the trigger for every event of the demo data', async () => {
    const [rows, events] = await Promise.all([
      prisma.attendanceLedger.findMany(),
      prisma.attendanceEvent.findMany(),
    ]);
    const byId = new Map(events.map((event) => [event.id, event]));
    const different = rows.filter(
      (row) =>
        !byId.has(row.eventId) ||
        buildLedgerPayload(byId.get(row.eventId)!, row.seq) !== row.payload,
    );
    expect(rows.length).toBeGreaterThan(3);
    expect(different).toEqual([]);
  });

  it('refuses direct edits while the triggers are active', async () => {
    const { eventIds, admin } = await createWorkplace();
    await expect(prisma.$executeRaw(falsify(eventIds[0]))).rejects.toThrow(
      'immutable',
    );
    await expect(
      prisma.$executeRaw`UPDATE attendance_ledger SET payload = 'x' WHERE event_id = ${eventIds[0]}::uuid`,
    ).rejects.toThrow('append-only');
    expect((await get('verify', admin)).ok).toBe(true);
  });

  it('exposes an edited event to the manager and to the worker', async () => {
    const { eventIds, admin, worker } = await createWorkplace();
    const receipt = await firstReceipt(worker);
    expect(await check(receipt, worker)).toEqual({
      status: 'valid',
      changes: [],
    });

    await bypassTriggers(falsify(eventIds[0]));

    const report = await get('verify', admin);
    expect(report).toMatchObject({
      ok: false,
      entries: 3,
      issueCount: 1,
      issues: [
        {
          kind: 'event_modified',
          seq: 1,
          employeeName: 'Test Employee',
          changes: [TIME_CHANGE],
        },
      ],
    });
    expect(await check(receipt, worker)).toEqual({
      status: 'event_changed',
      changes: [TIME_CHANGE],
    });
    const mine = await get('mine', worker);
    expect(mine.items.at(-1).check.status).toBe('event_changed');
  });

  it('exposes a deleted event', async () => {
    const { eventIds, admin, worker } = await createWorkplace();
    const receipt = await firstReceipt(worker);
    await bypassTriggers(
      Prisma.sql`DELETE FROM attendance_events WHERE id = ${eventIds[0]}::uuid`,
    );
    expect(await issues(admin)).toEqual([['event_deleted', 1]]);
    expect((await check(receipt, worker)).status).toBe('event_deleted');
  });

  it('exposes an event inserted behind the trigger', async () => {
    const { organizationId, branchId, employeeId, admin } =
      await createWorkplace();
    await bypassTriggers(
      Prisma.sql`INSERT INTO attendance_events (id, "organizationId", "branchId", "employeeId", type, occurred_at)
        VALUES (${randomUUID()}::uuid, ${organizationId}::uuid, ${branchId}::uuid, ${employeeId}::uuid, 'check_out', ${FALSIFIED}::timestamp)`,
    );
    const report = await get('verify', admin);
    expect(report.issues).toMatchObject([
      { kind: 'event_unrecorded', seq: null, employeeName: 'Test Employee' },
    ]);
  });

  it('exposes an edited, rehashed, or removed entry', async () => {
    const { organizationId, admin } = await createWorkplace();
    const where = Prisma.sql`WHERE organization_id = ${organizationId}::uuid AND seq = 2`;
    await bypassTriggers(
      Prisma.sql`UPDATE attendance_ledger SET payload = replace(payload, 'T16:00', 'T15:00') ${where}`,
    );
    expect(await issues(admin)).toEqual([['entry_modified', 2]]);

    await bypassTriggers(
      Prisma.sql`UPDATE attendance_ledger SET hash = ledger_digest(prev_hash || E'\n' || payload) ${where}`,
    );
    expect(await issues(admin)).toEqual([
      ['event_modified', 2],
      ['chain_broken', 3],
    ]);

    await bypassTriggers(Prisma.sql`DELETE FROM attendance_ledger ${where}`);
    expect(await issues(admin)).toEqual([
      ['entry_missing', 2],
      ['event_unrecorded', null],
    ]);
  });

  it('exposes a fully recomputed chain only through older proofs', async () => {
    const { organizationId, eventIds, admin, worker } = await createWorkplace();
    const receipt = await firstReceipt(worker);
    const checkpoint = await get('checkpoint', admin);

    await bypassTriggers(falsify(eventIds[0]));
    const events = await prisma.attendanceEvent.findMany({
      where: { organizationId },
    });
    let prevHash = GENESIS_HASH;
    const rewrites = eventIds.map((id, index) => {
      const event = events.find((item) => item.id === id)!;
      const payload = buildLedgerPayload(event, index + 1);
      const hash = ledgerEntryHash(prevHash, payload);
      const update = Prisma.sql`UPDATE attendance_ledger
        SET payload = ${payload}, prev_hash = ${prevHash}, hash = ${hash}
        WHERE event_id = ${id}::uuid`;
      prevHash = hash;
      return update;
    });
    await bypassTriggers(...rewrites);

    // The documented limit: the database alone looks perfectly consistent.
    const report = await get('verify', admin);
    expect(report.ok).toBe(true);
    // The proofs kept outside it do not agree.
    expect(report.head).toMatchObject({ seq: checkpoint.seq });
    expect(report.head.hash).not.toBe(checkpoint.hash);
    expect(await check(receipt, worker)).toEqual({
      status: 'entry_changed',
      changes: [TIME_CHANGE],
    });
  });

  it('keeps organizations, coworkers, and roles apart', async () => {
    const [ours, theirs] = [await createWorkplace(), await createWorkplace()];
    const receipt = await firstReceipt(ours.worker);
    const hidden = { status: 'entry_missing', changes: [] };
    const outsider = await createAccount(theirs.organizationId, 'super_admin');
    const unlinked = await createAccount(ours.organizationId, 'employee');

    expect(await check(receipt, theirs.worker)).toEqual(hidden);
    expect(await check(receipt, outsider)).toEqual(hidden);
    expect(await check(receipt, unlinked)).toEqual(hidden);
    expect((await check(receipt, ours.admin)).status).toBe('valid');

    await bypassTriggers(falsify(ours.eventIds[0]));
    expect((await get('verify', outsider)).ok).toBe(true);
    expect((await get('mine', unlinked)).items).toEqual([]);

    const manager = await createAccount(ours.organizationId, 'branch_manager');
    for (const path of ['verify', 'checkpoint']) {
      await get(path, ours.worker, 403);
      await get(path, manager, 403);
    }
    await request(app.getHttpServer()).get('/api/ledger/verify').expect(401);
  });

  it('publishes its key without an account and validates input', async () => {
    const { worker } = await createWorkplace();
    const receipt = await firstReceipt(worker);
    const response = await request(app.getHttpServer())
      .get('/api/ledger/public-key')
      .expect(200);
    expect(response.body).toEqual({
      algorithm: 'Ed25519',
      publicKey: receipt.publicKey,
      formats: {
        ledger: 'nawba-ledger-v1',
        receipt: 'nawba-receipt-v1',
        checkpoint: 'nawba-checkpoint-v1',
      },
    });
    await get('mine?page=0', worker, 400);
    await request(app.getHttpServer())
      .post('/api/ledger/check')
      .set('Authorization', worker)
      .send({ ...receipt, extra: true })
      .expect(400);
  });
});
