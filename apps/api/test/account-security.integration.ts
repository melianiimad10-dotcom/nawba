import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { totpCode, totpStep } from '../src/auth/totp';
import { PrismaService } from '../src/prisma/prisma.service';

const PASSWORD = randomBytes(12).toString('hex');

/** Needs DEMO_DATABASE_URL, migrated. Works on an organization created here. */
describe('Account security against PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let organizationId: string;
  let roleId: string;

  beforeAll(async () => {
    const url = process.env.DEMO_DATABASE_URL;
    if (!url) throw new Error('DEMO_DATABASE_URL is required.');
    process.env.DATABASE_URL = url;
    process.env.LOGIN_RATE_LIMIT_MAX = '1000';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
    const organization = await prisma.organization.create({ data: { name: 'Security test' } });
    organizationId = organization.id;
    roleId = (await prisma.role.create({ data: { organizationId, name: 'company_admin' } })).id;
  }, 60_000);

  afterAll(async () => {
    try {
      if (organizationId) {
        await prisma.$transaction([
          prisma.$executeRaw`ALTER TABLE audit_logs DISABLE TRIGGER USER`,
          prisma.$executeRaw`DELETE FROM audit_logs WHERE "organizationId" = ${organizationId}::uuid`,
          prisma.$executeRaw`ALTER TABLE audit_logs ENABLE TRIGGER USER`,
        ]);
        await prisma.user.deleteMany({ where: { organizationId } });
        await prisma.role.deleteMany({ where: { organizationId } });
        await prisma.organization.delete({ where: { id: organizationId } });
      }
    } finally {
      await app?.close();
    }
  }, 60_000);

  const http = () => request(app.getHttpServer());
  const login = (email: string, code?: string) =>
    http()
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Firefox/130.0')
      .send({ email, password: PASSWORD, code });
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const account = async () => {
    const email = `security-${randomUUID()}@example.test`;
    await prisma.user.create({
      data: {
        organizationId,
        email,
        passwordHash: await hash(PASSWORD, 4),
        fullName: 'Security test',
        userRoles: { create: { roleId, organizationId } },
      },
    });
    return email;
  };
  const signIn = async (email: string, code?: string) =>
    (await login(email, code).expect(201)).body.accessToken as string;
  /** Turns the second factor on with the previous step, so the current one stays unused. */
  const enable = async (token: string) => {
    const { body } = await http()
      .post('/api/auth/security/mfa/setup')
      .set(as(token))
      .send({ password: PASSWORD })
      .expect(201);
    const secret = body.secret as string;
    const { body: enabled } = await http()
      .post('/api/auth/security/mfa/enable')
      .set(as(token))
      .send({ code: totpCode(secret, totpStep(Date.now()) - 1) })
      .expect(201);
    return { secret, recoveryCodes: enabled.recoveryCodes as string[] };
  };
  const next = (secret: string) => totpCode(secret, totpStep(Date.now()) + 1);

  it('asks for a code, accepts it once, and never stores the secret in clear', async () => {
    const email = await account();
    const { secret } = await enable(await signIn(email));
    expect((await login(email).expect(401)).body.message).toBe('mfa_required');
    expect((await login(email, '000000').expect(401)).body.message).toBe('mfa_invalid');
    const code = next(secret);
    const statuses = await Promise.all([login(email, code), login(email, code)]);
    expect(statuses.map(({ status }) => status).sort()).toEqual([201, 401]);
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(row.mfaSecret).not.toContain(secret);
  });

  it('accepts each recovery code once, even in parallel', async () => {
    const email = await account();
    const { recoveryCodes } = await enable(await signIn(email));
    const tries = await Promise.all([
      login(email, recoveryCodes[0]),
      login(email, recoveryCodes[0].toLowerCase()),
    ]);
    expect(tries.map(({ status }) => status).sort()).toEqual([201, 401]);
    const token = tries.find(({ status }) => status === 201)?.body.accessToken;
    const { body } = await http().get('/api/auth/security').set(as(token)).expect(200);
    expect(body.recoveryCodesLeft).toBe(7);
  });

  it('locks the account after five wrong codes', async () => {
    const email = await account();
    const { secret } = await enable(await signIn(email));
    for (let attempt = 0; attempt < 5; attempt += 1) await login(email, '000000').expect(401);
    const { body } = await login(email, next(secret)).expect(401);
    expect(body.message).toBe('Invalid credentials');
  });

  it('signs a device out alone, and ignores the devices of others', async () => {
    const email = await account();
    const [first, second] = [await signIn(email), await signIn(email)];
    const stranger = await signIn(await account());
    const { body } = await http().get('/api/auth/security').set(as(first)).expect(200);
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions[0].device).toBe('Firefox · Windows');
    const other = body.sessions.find((session: { current: boolean }) => !session.current);
    const path = `/api/auth/security/sessions/${other.id}`;
    await http().delete(path).set(as(stranger)).expect(404);
    await http().get('/api/auth/me').set(as(second)).expect(200);
    await http().delete(path).set(as(first)).expect(200);
    await http().get('/api/auth/me').set(as(second)).expect(401);
    await http().post('/api/auth/logout').set(as(first)).expect(201);
    await http().get('/api/auth/me').set(as(first)).expect(401);
  });

  it('enabling the second factor signs the other devices out', async () => {
    const email = await account();
    const [first, second] = [await signIn(email), await signIn(email)];
    await enable(first);
    await http().get('/api/auth/me').set(as(second)).expect(401);
    await http().get('/api/auth/me').set(as(first)).expect(200);
  });

  it('needs the password and a code to turn the second factor off', async () => {
    const email = await account();
    const token = await signIn(email);
    const { secret } = await enable(token);
    const disable = (password: string, code: string) =>
      http().post('/api/auth/security/mfa/disable').set(as(token)).send({ password, code });
    await disable('wrong-password', next(secret)).expect(400);
    await disable(PASSWORD, '000000').expect(400);
    await disable(PASSWORD, next(secret)).expect(201);
    await login(email).expect(201);
  });
});
