import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Authorization (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves public health without a token', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });

  it('rejects unauthenticated organization listing', async () => {
    await request(app.getHttpServer())
      .get('/api/organizations')
      .expect(401);
  });

  it('rejects unauthenticated employee listing', async () => {
    await request(app.getHttpServer())
      .get('/api/employees')
      .expect(401);
  });

  it('rejects unauthenticated user management', async () => {
    await request(app.getHttpServer())
      .get('/api/users')
      .expect(401);
  });

  it('rejects unauthenticated attendance dashboard', async () => {
    await request(app.getHttpServer())
      .get('/api/attendance/dashboard')
      .expect(401);
  });
});
