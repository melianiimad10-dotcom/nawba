import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import {
  checkRegister,
  compareWithColleague,
  comparisonCode,
  EMPTY_RECORD,
  headToQr,
  holdsEntry,
  isInclusionProof,
  isTreeHead,
  type WitnessRecord,
  type WitnessServer,
} from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  buildLedgerPayload,
  GENESIS_HASH,
  ledgerEntryHash,
} from '../src/ledger/ledger.format';
import { PrismaService } from '../src/prisma/prisma.service';
import { bypassLedgerTriggers } from './ledger-tampering';

const FALSIFIED = '2026-12-20T07:45:00.000Z';
const now = () => new Date().toISOString();

type Workplace = Awaited<ReturnType<typeof createWorkplace>>;

let app: INestApplication;
let prisma: PrismaService;
const organizationIds: string[] = [];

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
  const { id } = await prisma.user.create({
    data: {
      organizationId,
      employeeId,
      email: `witness-${randomUUID()}@example.test`,
      passwordHash: randomBytes(24).toString('hex'),
      fullName: `Witness ${role}`,
      userRoles: { create: { roleId, organizationId } },
    },
  });
  const jwt = app.get(JwtService, { strict: false });
  return `Bearer ${await jwt.signAsync({ sub: id })}`;
}

async function createWorkplace(events = 5) {
  const { id: organizationId } = await prisma.organization.create({
    data: { name: 'Witness test' },
  });
  organizationIds.push(organizationId);
  const { id: branchId } = await prisma.branch.create({
    data: { organizationId, name: 'Test branch' },
  });
  const [worker, colleague] = await Promise.all(
    ['W-1', 'W-2'].map((employeeNumber) =>
      prisma.employee.create({
        data: {
          organizationId,
          branchId,
          employeeNumber,
          fullName: 'Test Employee',
          startDate: new Date('2026-01-01'),
        },
      }),
    ),
  );
  const place = {
    organizationId,
    branchId,
    employeeId: worker.id,
    colleagueId: colleague.id,
    admin: await createAccount(organizationId, 'company_admin'),
    worker: await createAccount(organizationId, 'employee', worker.id),
    colleague: await createAccount(organizationId, 'employee', colleague.id),
  };
  for (let i = 0; i < events; i += 1) await punch(place, i);
  return place;
}

/** One real punch, recorded in the register by the SQL trigger. */
function punch(
  place: { organizationId: string; branchId: string; employeeId: string },
  minute: number,
) {
  const { organizationId, branchId, employeeId } = place;
  return prisma.attendanceEvent.create({
    data: {
      organizationId,
      branchId,
      employeeId,
      type: minute % 2 ? 'check_out' : 'check_in',
      occurredAt: new Date(Date.UTC(2026, 11, 20, 7, minute)),
    },
  });
}

function call(path: string, authorization: string) {
  return request(app.getHttpServer())
    .get(`/api/witness/${path}`)
    .set('Authorization', authorization);
}

async function get(path: string, authorization: string, status = 200) {
  return (await call(path, authorization).expect(status)).body;
}

/** The questions of the web application, put directly to the API. */
function phoneServer(authorization: string): WitnessServer {
  const ask = async (path: string) => {
    const { status, body } = await call(path, authorization);
    if (status === 409) return null;
    if (status !== 200) throw new Error(`Status ${status}`);
    return body;
  };
  return {
    head: () => ask('head'),
    root: (size) => ask(`root?size=${size}`),
    consistency: (from, to) => ask(`consistency?from=${from}&to=${to}`),
  };
}

const visit = (place: Workplace, record: WitnessRecord = EMPTY_RECORD) =>
  checkRegister(record, place.organizationId, phoneServer(place.worker), now());

/**
 * The attack of docs/ATTENDANCE_LEDGER.md: move one punch, then recompute
 * every hash. The triggers are off only inside this one transaction.
 */
async function rewriteWholeChain({ organizationId }: Workplace, seq: number) {
  const [rows, events] = await Promise.all([
    prisma.attendanceLedger.findMany({
      where: { organizationId },
      orderBy: { seq: 'asc' },
    }),
    prisma.attendanceEvent.findMany({ where: { organizationId } }),
  ]);
  const byId = new Map(events.map((event) => [event.id, event]));
  const target = rows.find((row) => row.seq === seq)!.eventId;
  byId.get(target)!.occurredAt = new Date(FALSIFIED);
  let prevHash = GENESIS_HASH;
  const updates = rows.map((row) => {
    const payload = buildLedgerPayload(byId.get(row.eventId)!, row.seq);
    const hash = ledgerEntryHash(prevHash, payload);
    const update = Prisma.sql`UPDATE attendance_ledger
      SET payload = ${payload}, prev_hash = ${prevHash}, hash = ${hash}
      WHERE id = ${row.id}::uuid`;
    prevHash = hash;
    return update;
  });
  await bypassLedgerTriggers(prisma, [
    Prisma.sql`UPDATE attendance_events SET occurred_at = ${FALSIFIED}::timestamp WHERE id = ${target}::uuid`,
    ...updates,
  ]);
}

async function chainLooksIntact({ admin }: Workplace): Promise<boolean> {
  const { body } = await request(app.getHttpServer())
    .get('/api/ledger/verify')
    .set('Authorization', admin)
    .expect(200);
  return body.ok;
}

async function removeOrganizations() {
  if (organizationIds.length === 0) return;
  const ids = Prisma.join(organizationIds.map((id) => Prisma.sql`${id}::uuid`));
  await bypassLedgerTriggers(prisma, [
    Prisma.sql`DELETE FROM attendance_ledger WHERE organization_id IN (${ids})`,
    Prisma.sql`DELETE FROM attendance_events WHERE "organizationId" IN (${ids})`,
  ]);
  const where = { organizationId: { in: organizationIds } };
  await prisma.user.deleteMany({ where });
  await prisma.role.deleteMany({ where });
  await prisma.employee.deleteMany({ where });
  await prisma.branch.deleteMany({ where });
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
}

/** Needs DEMO_DATABASE_URL, migrated; creates and removes its own companies. */
describe('Witnesses against PostgreSQL', () => {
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

  it('accepts ordinary growth, one or several punches at a time', async () => {
    const place = await createWorkplace();
    let { record, result } = await visit(place);
    expect(result).toBe('first');
    for (const added of [1, 2, 5]) {
      for (let i = 0; i < added; i += 1) await punch(place, added * 10 + i);
      ({ record, result } = await visit(place, record));
      expect(result).toBe('grown');
    }
    expect(record.kept!.head.size).toBe(13);
    expect((await visit(place, record)).result).toBe('unchanged');
  });

  it('detects a fully recomputed chain that /ledger/verify calls valid', async () => {
    const place = await createWorkplace();
    const before = (await visit(place)).record;
    await rewriteWholeChain(place, 2);
    expect(await chainLooksIntact(place)).toBe(true);

    const same = await visit(place, before);
    expect(same.result).toBe('conflict');
    expect(same.record.kept).toEqual(before.kept);
    expect(same.record.conflict).toMatchObject({
      kind: 'rewritten',
      counter: { size: 5 },
    });

    // Later punches do not cover it up.
    await punch(place, 30);
    expect(await chainLooksIntact(place)).toBe(true);
    const grown = await visit(place, before);
    expect(grown.record.conflict).toMatchObject({
      kind: 'rewritten',
      received: { size: 6 },
      counter: { size: 5 },
    });

    // A phone that starts now sees nothing: only an earlier witness can tell.
    expect((await visit(place)).result).toBe('first');
  });

  it('computes leaves from the content, whatever hash is stored', async () => {
    const place = await createWorkplace();
    const before = (await visit(place)).record;
    await bypassLedgerTriggers(prisma, [
      Prisma.sql`UPDATE attendance_ledger SET payload = replace(payload, 'check_in', 'check_out')
        WHERE organization_id = ${place.organizationId}::uuid AND seq = 3`,
    ]);
    expect((await visit(place, before)).record.conflict?.kind).toBe('rewritten');
  });

  it('detects a register that became shorter', async () => {
    const place = await createWorkplace();
    const before = (await visit(place)).record;
    await bypassLedgerTriggers(prisma, [
      Prisma.sql`DELETE FROM attendance_ledger WHERE organization_id = ${place.organizationId}::uuid AND seq > 3`,
      Prisma.sql`DELETE FROM attendance_events e WHERE e."organizationId" = ${place.organizationId}::uuid
        AND NOT EXISTS (SELECT 1 FROM attendance_ledger l WHERE l.event_id = e.id)`,
    ]);
    expect(await chainLooksIntact(place)).toBe(true);
    const { record } = await visit(place, before);
    expect(record.conflict).toMatchObject({
      kind: 'shrunk',
      kept: { size: 5 },
      received: { size: 3 },
    });
  });

  it('lets two phones compare what they saw', async () => {
    const place = await createWorkplace();
    const { record } = await visit(place);
    await punch(place, 20);
    const theirs = await get('head', place.colleague);
    const compare = (text: string) =>
      compareWithColleague(record, text, phoneServer(place.worker), now());
    expect((await compare(headToQr(theirs))).result).toBe('same');
    expect((await compare(comparisonCode(theirs))).result).toBe('same');

    await rewriteWholeChain(place, 1);
    const falsified = await get('head', place.colleague);
    expect((await compare(comparisonCode(falsified))).result).toBe('different');
    const scanned = await compare(headToQr(falsified));
    expect(scanned.record.conflict?.kind).toBe('split_view');
  });

  it('proves own entries only', async () => {
    const place = await createWorkplace();
    await punch({ ...place, employeeId: place.colleagueId }, 40);
    const head = await get('head', place.worker);
    const latest = await get(`inclusion?size=${head.size}`, place.worker);
    expect(isInclusionProof(latest)).toBe(true);
    expect(latest).toMatchObject({ seq: 5, index: 4, size: 6 });
    expect(holdsEntry(head, latest)).toBe(true);
    const altered = latest.payload.replace('07:04', '07:44');
    expect(holdsEntry(head, { ...latest, payload: altered })).toBe(false);

    expect((await get('inclusion?seq=6', place.colleague)).seq).toBe(6);
    await get('inclusion?seq=6', place.worker, 404);
    await get('inclusion?seq=5&size=4', place.worker, 404);
    await get('inclusion', place.admin, 404);
  });

  it('keeps companies apart and refuses wrong questions', async () => {
    const [ours, theirs] = [await createWorkplace(), await createWorkplace(2)];
    const head = await get('head', ours.worker);
    const other = await get('head', theirs.worker);
    expect(isTreeHead(head)).toBe(true);
    expect(other).toMatchObject({
      organizationId: theirs.organizationId,
      size: 2,
    });
    await get('inclusion?seq=1', theirs.colleague, 404);
    await get('root?size=3', theirs.worker, 409);
    await get('consistency?from=1&to=3', theirs.worker, 409);
    await get('consistency?from=2&to=1', ours.worker, 400);
    await get('root?size=-1', ours.worker, 400);
    for (const path of ['head', 'root?size=1', 'status', 'inclusion']) {
      await request(app.getHttpServer()).get(`/api/witness/${path}`).expect(401);
    }
    const outside = await compareWithColleague(
      (await visit(ours)).record,
      headToQr(other),
      phoneServer(ours.worker),
      now(),
    );
    expect(outside.result).toBe('other_company');
  });

  it('counts phones without names and shows conflicts to administrators', async () => {
    const [place, other] = [await createWorkplace(), await createWorkplace(1)];
    const report = (authorization: string, body: object, status = 200) =>
      request(app.getHttpServer())
        .post('/api/witness/report')
        .set('Authorization', authorization)
        .send(body)
        .expect(status);
    const root = () => randomBytes(32).toString('hex');
    const kept = { size: 5, root: root(), conflict: false };
    // Two tabs at once, then a later state: still one phone and one row.
    await Promise.all([report(place.worker, kept), report(place.worker, kept)]);
    const last = { size: 6, root: root(), conflict: false };
    await report(place.worker, last);
    const where = { organizationId: place.organizationId };
    expect(await prisma.ledgerWitness.count({ where })).toBe(1);

    expect(await get('status', place.colleague)).toEqual({
      colleagues: 1,
      days: 7,
      conflicts: null,
    });
    expect((await get('status', place.worker)).colleagues).toBe(0);
    expect((await get('status', other.admin)).colleagues).toBe(0);

    await report(place.worker, { ...last, conflict: true });
    await report(place.worker, last);
    const { conflicts } = await get('status', place.admin);
    expect(conflicts.phones).toBe(1);
    expect(Date.now() - Date.parse(conflicts.lastAt)).toBeLessThan(60_000);
    expect((await get('status', other.admin)).conflicts).toEqual({
      phones: 0,
      lastAt: null,
    });
    await report(place.worker, { ...last, name: 'x' }, 400);
    await report(place.worker, { ...last, root: 'x' }, 400);

    for (let i = 0; i < 25; i += 1) {
      await report(place.colleague, { size: 1, root: root(), conflict: true });
    }
    expect(await prisma.ledgerWitness.count({ where })).toBe(21);
  });
});
