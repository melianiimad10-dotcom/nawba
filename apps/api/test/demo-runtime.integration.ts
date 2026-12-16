import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const EMPLOYEE_EMAIL = 'employee.demo@example.test';

/**
 * Runs against the local demo PostgreSQL database. It is intentionally
 * excluded from the default Jest config and run through
 * `apps/api/jest.integration.config.js`.
 */
describe('Demo runtime integration', () => {
  let app: INestApplication;
  let token = '';
  let employeePassword = '';

  beforeAll(async () => {
    // ConfigModule.forRoot loads the root .env at import time, which points
    // at the development database. The demo stack is configured through
    // DEMO_DATABASE_URL, so override it before Nest instantiates PrismaClient.
    const demoDatabaseUrl = process.env.DEMO_DATABASE_URL;
    const demoEmployeePassword = process.env.SEED_EMPLOYEE_PASSWORD;
    if (!demoDatabaseUrl || !demoEmployeePassword) {
      throw new Error(
        'DEMO_DATABASE_URL and SEED_EMPLOYEE_PASSWORD are required to run the demo integration tests.',
      );
    }
    employeePassword = demoEmployeePassword;
    process.env.DATABASE_URL = demoDatabaseUrl;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await app?.close();
  });

  it('serves the health check', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });

  it('reports the database as ready', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health/ready')
      .expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      database: 'up',
    });
  });

  it('logs in the seeded demo employee', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: EMPLOYEE_EMAIL,
        password: employeePassword,
      })
      .expect(201);

    expect(response.body.accessToken).toEqual(
      expect.any(String),
    );
    expect(response.body.user).toMatchObject({
      email: EMPLOYEE_EMAIL,
      roles: ['employee'],
    });
    expect(response.body.user.employeeId).toEqual(
      expect.any(String),
    );

    token = response.body.accessToken as string;
  });

  it('lists shifts and assignments for the administrator', async () => {
    const admin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: process.env.SEED_ADMIN_EMAIL,
        password: process.env.SEED_ADMIN_PASSWORD,
      })
      .expect(201);

    const adminToken = admin.body.accessToken as string;

    const shifts = await request(app.getHttpServer())
      .get('/api/shifts')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(shifts.body)).toBe(true);
    expect(shifts.body.length).toBeGreaterThanOrEqual(2);

    const assignments = await request(app.getHttpServer())
      .get('/api/shifts/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(Array.isArray(assignments.body)).toBe(true);
  });

  it('denies employee access to shift management', async () => {
    await request(app.getHttpServer())
      .get('/api/shifts')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('returns the linked employee profile', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.employee).toMatchObject({
      employeeNumber: 'SM-007',
      status: 'active',
    });
  });

  it('returns the employee own attendance for today', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/me/attendance/today')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.date).toEqual(expect.any(String));
    expect(response.body.status).toEqual(expect.any(String));
  });

  it('denies employee access to account management', async () => {
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('denies employee access to QR administration', async () => {
    await request(app.getHttpServer())
      .get('/api/qr-codes')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('rejects unauthenticated profile access', async () => {
    await request(app.getHttpServer())
      .get('/api/me/profile')
      .expect(401);
  });
});
