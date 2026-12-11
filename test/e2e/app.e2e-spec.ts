import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { sha256Hex } from '@/common/utils/crypto.util';
import type { DatabaseService } from '@/database/database.service';
import { TEST_PASSWORD } from '../fixtures/auth.fixtures';
import { createTestUser, resetDatabase, seedRbacFixtures } from '../factories/user.factory';
import { createTestApp } from '../helpers/test-app.helper';

describe('Enterprise NestJS API (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    const setup = await createTestApp();
    app = setup.app;
    db = setup.db;
  });

  beforeEach(async () => {
    await resetDatabase(db);
  });

  afterAll(async () => {
    await resetDatabase(db);
    await app.close();
  });

  it('GET /api/v1/health/liveness & readiness succeed', async () => {
    await request(app.getHttpServer()).get('/api/v1/health/liveness').expect(200);
    const ready = await request(app.getHttpServer()).get('/api/v1/health/readiness').expect(200);
    expect(ready.body.status).toBe('ok');
  });

  it('covers registration, login, cookies, refresh rotation, reuse detection, password reset, and logout', async () => {
    await seedRbacFixtures(db);

    // 1. Validation error check
    const badReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'not-email', password: '123' })
      .expect(400);
    expect(badReg.body.error.code).toBe('VALIDATION_ERROR');
    expect(badReg.body.error.details.email).toBeDefined();

    // 2. Register
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'e2e@example.com', password: TEST_PASSWORD, firstName: 'E2E' })
      .expect(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.user.email).toBe('e2e@example.com');

    // 3. Duplicate email -> 409
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'e2e@example.com', password: TEST_PASSWORD })
      .expect(409);

    // 4. Login -> cookies + tokens
    const agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'e2e@example.com', password: TEST_PASSWORD })
      .expect(200);
    const firstRefreshToken = login.body.data.refreshToken as string;

    // 5. Protected /auth/me works via HttpOnly cookie
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.data.email).toBe('e2e@example.com');

    // 6. Unauthenticated /auth/me -> 401
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    // 7. Refresh rotation succeeds
    const refreshed = await agent.post('/api/v1/auth/refresh').send({}).expect(200);
    expect(refreshed.body.data.refreshToken).not.toBe(firstRefreshToken);

    // 8. Reuse detection: replaying old refresh token revokes family
    const reuse = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // 9. Password reset flow
    const rawReset = 'a'.repeat(32);
    await db.authActionToken.create({
      data: {
        userId: login.body.data.user.id,
        tokenHash: sha256Hex(rawReset),
        type: 'PASSWORD_RESET',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: rawReset, newPassword: 'UpdatedPassword123!' })
      .expect(200);

    // 10. Logout clears cookies
    await agent.post('/api/v1/auth/logout').send({}).expect(200);
  });

  it('enforces RBAC permissions, user CRUD, pagination, invalid ObjectId, files, and jobs', async () => {
    const { adminRole, userRole } = await seedRbacFixtures(db);
    await createTestUser(db, {
      email: 'admin@example.com',
      roleIds: [adminRole.id],
    });
    await createTestUser(db, {
      email: 'member@example.com',
      roleIds: [userRole.id],
    });

    const userLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'member@example.com', password: TEST_PASSWORD })
      .expect(200);
    const userToken = userLogin.body.data.accessToken as string;

    // Standard user forbidden from listing users
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: TEST_PASSWORD })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    // Admin lists paginated users
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/users?page=1&limit=5&search=member')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listRes.body.meta.total).toBe(1);
    expect(listRes.body.data[0].email).toBe('member@example.com');

    // Invalid ObjectId returns 400 INVALID_OBJECT_ID
    const badIdRes = await request(app.getHttpServer())
      .get('/api/v1/users/not-an-id')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(badIdRes.body.error.code).toBe('INVALID_OBJECT_ID');

    // Admin creates, updates, and soft-deletes a user
    const created = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'newuser@example.com', password: TEST_PASSWORD, firstName: 'New' })
      .expect(201);
    const createdId = created.body.data.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/users/${createdId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // File upload + download + delete
    const upload = await request(app.getHttpServer())
      .post('/api/v1/files/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('col1,col2\n1,2\n'), {
        filename: 'report.csv',
        contentType: 'text/csv',
      })
      .expect(201);
    const fileId = upload.body.data.id as string;

    await request(app.getHttpServer())
      .get(`/api/v1/files/${fileId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/files/${fileId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Job dispatch (works gracefully even when QUEUE_ENABLED=false)
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs/dispatch')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taskType: 'welcome-email', recipientEmail: 'member@example.com' })
      .expect(201);
    expect(jobRes.body.data.name).toBe('welcome-email');
  });
});
