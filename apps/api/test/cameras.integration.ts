import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import type { CameraAccessPage, CameraDto, CameraWatch } from '@nawba/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CameraSweepService } from '../src/cameras/camera-sweep.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { FakeMediaServer } from './fake-media-server';

const secret = () => randomBytes(24).toString('hex');
const PASSWORD_MARK = 'markedword';
const ADDRESS = `rtsp://viewer:${PASSWORD_MARK}@192.168.1.20/live`;

/** Needs DEMO_DATABASE_URL, migrated. Works on organizations created here. */
describe('Cameras against PostgreSQL', () => {
  const media = new FakeMediaServer();
  const internal = secret();
  const organizationIds: string[] = [];
  let app: INestApplication;
  let prisma: PrismaService;
  let ours: Awaited<ReturnType<typeof createCompany>>;
  let theirs: Awaited<ReturnType<typeof createCompany>>;

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    process.env.CAMERA_SECRET_KEY = secret();
    process.env.MEDIA_INTERNAL_SECRET = internal;
    process.env.MEDIA_API_URL = await media.start();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
    ours = await createCompany();
    theirs = await createCompany();
  }, 60_000);

  afterAll(async () => {
    try {
      if (prisma) await removeCompanies();
    } finally {
      await app?.close();
      media.stop();
    }
  }, 60_000);

  async function removeCompanies() {
    const where = { organizationId: { in: organizationIds } };
    const ids = organizationIds.map((id) => Prisma.sql`${id}::uuid`);
    // Both registers refuse deletions: only a database owner can clean up. One
    // transaction, so that a failure leaves the protections in place.
    const inCompanies = Prisma.sql`IN (${Prisma.join(ids)})`;
    await prisma.$transaction([
      prisma.$executeRaw`ALTER TABLE camera_accesses DISABLE TRIGGER USER`,
      prisma.$executeRaw`ALTER TABLE audit_logs DISABLE TRIGGER USER`,
      prisma.$executeRaw`DELETE FROM camera_accesses WHERE organization_id ${inCompanies}`,
      prisma.$executeRaw`DELETE FROM audit_logs WHERE "organizationId" ${inCompanies}`,
      prisma.$executeRaw`ALTER TABLE audit_logs ENABLE TRIGGER USER`,
      prisma.$executeRaw`ALTER TABLE camera_accesses ENABLE TRIGGER USER`,
    ]);
    await prisma.camera.deleteMany({ where });
    await prisma.user.deleteMany({ where });
    await prisma.role.deleteMany({ where });
    await prisma.employee.deleteMany({ where });
    await prisma.branch.deleteMany({ where });
    await prisma.organization.deleteMany({
      where: { id: { in: organizationIds } },
    });
  }

  async function createAccount(
    organizationId: string,
    role: string,
    scope: { branchId?: string; employeeId?: string } = {},
  ) {
    const { id: roleId } = await prisma.role.create({
      data: { organizationId, name: role },
    });
    const user = await prisma.user.create({
      data: {
        organizationId,
        ...scope,
        email: `camera-${randomUUID()}@example.test`,
        passwordHash: secret(),
        fullName: `Camera ${role}`,
        userRoles: { create: { roleId, organizationId } },
      },
    });
    const token = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: user.id });
    return `Bearer ${token}`;
  }

  /** Two branches with one camera each, and one account per role. */
  async function createCompany() {
    const { id } = await prisma.organization.create({
      data: { name: 'Camera test' },
    });
    organizationIds.push(id);
    const branchIds: string[] = [];
    const cameraIds: string[] = [];
    for (const name of ['First', 'Second']) {
      const branch = await prisma.branch.create({
        data: { organizationId: id, name },
      });
      branchIds.push(branch.id);
      const camera = await prisma.camera.create({
        data: {
          organizationId: id,
          branchId: branch.id,
          name: `${name} camera`,
          zone: 'shop',
          source: 'device',
          noticePosted: true,
          enabled: true,
        },
      });
      cameraIds.push(camera.id);
    }
    const [branchId] = branchIds;
    const employee = await prisma.employee.create({
      data: {
        organizationId: id,
        branchId,
        employeeNumber: 'C-1',
        fullName: 'Test Employee',
        startDate: new Date('2026-01-01'),
      },
    });
    return {
      id,
      branchIds,
      cameraIds,
      admin: await createAccount(id, 'company_admin'),
      root: await createAccount(id, 'super_admin'),
      manager: await createAccount(id, 'branch_manager', { branchId }),
      hr: await createAccount(id, 'hr_manager', { branchId }),
      accountant: await createAccount(id, 'accountant', { branchId }),
      employee: await createAccount(id, 'employee', {
        employeeId: employee.id,
      }),
    };
  }

  function call(method: 'get' | 'post' | 'patch', path: string, as: string) {
    return request(app.getHttpServer())
      [method](`/api/cameras${path}`)
      .set('Authorization', as);
  }

  async function watch(cameraId: string, as: string): Promise<CameraWatch> {
    const response = await call('post', `/${cameraId}/watch`, as)
      .send({ purpose: 'security' })
      .expect(200);
    return response.body;
  }

  /** The question the media server asks when a browser connects. */
  function connect(watched: CameraWatch, action = 'read', key = internal) {
    const [user, password] = watched.token.split(':');
    const path = watched.url.split('/').at(-2);
    return request(app.getHttpServer())
      .post('/api/internal/media/auth')
      .auth('media', key)
      .send({ action, path, protocol: 'webrtc', user, password });
  }

  /** Registers the connection the media server would now have. */
  function connected(watched: CameraWatch): string {
    const id = randomUUID();
    media.sessions.push({
      id,
      path: watched.url.split('/').at(-2)!,
      state: 'read',
      user: watched.accessId,
    });
    return id;
  }

  const stillConnected = (id: string) =>
    media.sessions.some((session) => session.id === id);

  it('shows cameras by role and branch, never across companies', async () => {
    const names = async (as: string) => {
      const { body } = await call('get', '', as).expect(200);
      return (body as CameraDto[]).map(({ name }) => name);
    };
    expect(await names(ours.admin)).toEqual(['First camera', 'Second camera']);
    expect(await names(ours.root)).toHaveLength(2);
    expect(await names(ours.manager)).toEqual(['First camera']);
    for (const role of ['hr', 'accountant', 'employee'] as const) {
      await call('get', '', ours[role]).expect(403);
      await call('get', '/accesses', ours[role]).expect(403);
      await call('post', `/${ours.cameraIds[0]}/watch`, ours[role])
        .send({ purpose: 'security' })
        .expect(403);
    }
    const body = { purpose: 'security' };
    const [foreign] = theirs.cameraIds;
    for (const as of [ours.root, ours.admin, ours.manager]) {
      await call('post', `/${foreign}/watch`, as).send(body).expect(404);
    }
    await call('patch', `/${foreign}`, ours.root).send({}).expect(404);
    await call('post', `/${ours.cameraIds[1]}/watch`, ours.manager)
      .send(body)
      .expect(404);
    await call('post', `/${ours.cameraIds[0]}/publish`, ours.manager).expect(
      403,
    );
  });

  it('writes the viewing before it can be used, and never erases it', async () => {
    const watched = await watch(ours.cameraIds[0], ours.manager);
    expect(watched.url).toMatch(/^\/media\/cam-[0-9a-f]{40}\/whep$/);
    const where = { id: watched.accessId };
    const row = await prisma.cameraAccess.findUniqueOrThrow({ where });
    expect(row).toMatchObject({ purpose: 'security', endedAt: null });

    await expect(prisma.cameraAccess.delete({ where })).rejects.toThrow(
      'cannot be deleted',
    );
    await expect(prisma.$executeRaw`TRUNCATE camera_accesses`).rejects.toThrow(
      'cannot be deleted',
    );
    const refused = 'only be prolonged or closed';
    for (const data of [
      { purpose: 'maintenance' as const },
      { startedAt: new Date(0) },
      { lastSeenAt: new Date(0) },
    ]) {
      await expect(prisma.cameraAccess.update({ where, data })).rejects.toThrow(
        refused,
      );
    }
    await call(
      'post',
      `/accesses/${watched.accessId}/end`,
      ours.manager,
    ).expect(204);
    await expect(
      prisma.cameraAccess.update({ where, data: { endedAt: null } }),
    ).rejects.toThrow(refused);
  });

  it('lets only the viewer prolong or end a viewing', async () => {
    const watched = await watch(ours.cameraIds[0], ours.manager);
    const session = connected(watched);
    const path = `/accesses/${watched.accessId}`;
    await call('post', `${path}/keep-alive`, ours.admin).expect(404);
    await call('post', `${path}/end`, ours.admin).expect(404);
    await call('post', `${path}/keep-alive`, ours.manager).expect(204);
    expect(stillConnected(session)).toBe(true);
    await call('post', `${path}/end`, ours.manager).expect(204);
    await call('post', `${path}/end`, ours.manager).expect(204);
    expect(stillConnected(session)).toBe(false);
    await call('post', `${path}/keep-alive`, ours.manager).expect(410);
    await connect(watched).expect(401);
  });

  it('answers the media server only, and refuses misused tokens', async () => {
    const watched = await watch(ours.cameraIds[0], ours.admin);
    const { body } = await connect(watched).expect(200);
    expect(Date.parse(body.expireAt)).toBeGreaterThan(Date.now());
    await connect(watched, 'publish').expect(401);
    await connect(watched, 'read', secret()).expect(401);
    await request(app.getHttpServer())
      .post('/api/internal/media/auth')
      .set('Authorization', ours.admin)
      .send({})
      .expect(401);
  });

  it('cuts viewers at once when a camera is disabled', async () => {
    const [cameraId] = theirs.cameraIds;
    const watched = await watch(cameraId, theirs.admin);
    const session = connected(watched);
    const { body } = await call('patch', `/${cameraId}`, theirs.admin)
      .send({ enabled: false })
      .expect(200);
    expect(body).toMatchObject({ status: 'disabled', viewers: 0 });
    expect(stillConnected(session)).toBe(false);
    await connect(watched).expect(401);
    await call('post', `/${cameraId}/watch`, theirs.admin)
      .send({ purpose: 'security' })
      .expect(409);
    await call(
      'post',
      `/accesses/${watched.accessId}/keep-alive`,
      theirs.admin,
    ).expect(410);
  });

  it('ends silent viewings once, even with several sweeps at a time', async () => {
    const watched = await watch(ours.cameraIds[1], ours.admin);
    const alive = await watch(ours.cameraIds[1], ours.admin);
    const [session, other] = [connected(watched), connected(alive)];
    const later = new Date(Date.now() + 60_000);
    await prisma.cameraAccess.update({
      where: { id: alive.accessId },
      data: { lastSeenAt: later },
    });
    const sweeper = app.get(CameraSweepService, { strict: false });
    await Promise.all([1, 2, 3].map(() => sweeper.sweep(later)));
    const row = await prisma.cameraAccess.findUniqueOrThrow({
      where: { id: watched.accessId },
    });
    expect(row.endedAt).toEqual(row.lastSeenAt);
    expect(stillConnected(session)).toBe(false);
    expect(stillConnected(other)).toBe(true);
  });

  it('tells employees who watched by role, without the name', async () => {
    await watch(ours.cameraIds[0], ours.manager);
    await watch(ours.cameraIds[1], ours.admin);
    const page = async (path: string, as: string) => {
      const { body } = await call('get', path, as).expect(200);
      return body as CameraAccessPage;
    };
    const seen = await page('/accesses/my-branch', ours.employee);
    expect(seen.items.length).toBeGreaterThan(0);
    for (const item of seen.items) {
      expect(item).toMatchObject({
        branchName: 'First',
        cameraName: 'First camera',
        viewerName: null,
      });
    }
    expect(seen.items[0].viewerRole).toBe('branch_manager');
    expect(JSON.stringify(seen)).not.toContain('Camera branch_manager');

    const managed = await page('/accesses', ours.manager);
    expect(managed.items.every((i) => i.branchName === 'First')).toBe(true);
    const all = await page('/accesses', ours.admin);
    expect(all.items[0]).toMatchObject({
      branchName: 'Second',
      viewerName: 'Camera company_admin',
    });
    expect(all.total).toBeGreaterThan(managed.total);
  });

  it('stores an address encrypted and never shows it', async () => {
    const input = {
      branchId: ours.branchIds[0],
      name: 'Door',
      zone: 'entrance',
      source: 'rtsp',
      url: ADDRESS,
      noticePosted: true,
      enabled: false,
    };
    const { body } = await call('post', '', ours.admin).send(input).expect(201);
    await call('patch', `/${body.id}`, ours.admin)
      .send({ url: ADDRESS, name: 'Main door' })
      .expect(200);
    const refused = await call('post', '', ours.admin)
      .send({ ...input, url: ADDRESS.replace('192.168.1.20', '127.0.0.1') })
      .expect(400);
    await call('post', '', ours.admin)
      .send({ ...input, enabled: true, noticePosted: false })
      .expect(400);
    await call('post', '', ours.manager).send(input).expect(403);
    await call('post', '', ours.admin)
      .send({ ...input, branchId: theirs.branchIds[0] })
      .expect(404);
    await call('post', `/${body.id}/archive`, ours.admin).expect(204);
    await call('patch', `/${body.id}`, ours.admin).send({}).expect(404);

    const [row, audits] = await Promise.all([
      prisma.camera.findUniqueOrThrow({ where: { id: body.id } }),
      prisma.auditLog.findMany({ where: { entityId: body.id } }),
    ]);
    expect(audits.map(({ action }) => action).sort()).toEqual([
      'camera.archived',
      'camera.created',
      'camera.updated',
    ]);
    const visible = JSON.stringify([body, refused.body, row, audits]);
    expect(visible).not.toContain(PASSWORD_MARK);
    expect(JSON.stringify([body, audits])).not.toContain(row.encryptedUrl);
  });
});
