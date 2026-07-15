import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

describe('Admin user management (FR-002, FR-004)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    app = buildApp();
    await app.ready();

    const loginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD });
    adminCookies = loginRes.headers['set-cookie'] as unknown as string[];
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await app.close();
    await getDb().destroy();
  });

  it('creates a teacher account visible in the roster and able to sign in', async () => {
    const email = `teacher-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Test Teacher', email, password: 'Password123!' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.role).toBe('teacher');
    expect(createRes.body.status).toBe('active');
    createdUserIds.push(createRes.body.id);

    const listRes = await request(app.server).get('/api/v0/admin/users').set('Cookie', adminCookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((u: { id: string }) => u.id === createRes.body.id)).toBe(true);

    const teacherLoginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email, password: 'Password123!' });
    expect(teacherLoginRes.status).toBe(200);
  });

  it('creates a student account', async () => {
    const email = `student-${randomUUID()}@example.com`;
    const res = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'Test Student', email, password: 'Password123!' });

    expect(res.status).toBe(201);
    expect(res.body.role).toBe('student');
    createdUserIds.push(res.body.id);
  });

  it('rejects a duplicate email', async () => {
    const email = `dup-${randomUUID()}@example.com`;
    const first = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Dup', email, password: 'Password123!' });
    createdUserIds.push(first.body.id);

    const second = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Dup2', email, password: 'Password123!' });

    expect(second.status).toBe(409);
  });

  it('rejects invalid input', async () => {
    const res = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: '', email: 'not-an-email', password: 'x' });

    expect(res.status).toBe(400);
  });

  it('suspends and unsuspends a teacher, blocking sign-in while suspended', async () => {
    const email = `suspend-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Suspend Me', email, password: 'Password123!' });
    const userId = createRes.body.id;
    createdUserIds.push(userId);

    const suspendRes = await request(app.server)
      .post(`/api/v0/admin/users/${userId}/suspend`)
      .set('Cookie', adminCookies);
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.status).toBe('suspended');

    const blockedLogin = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email, password: 'Password123!' });
    expect(blockedLogin.status).toBe(401);

    const unsuspendRes = await request(app.server)
      .post(`/api/v0/admin/users/${userId}/unsuspend`)
      .set('Cookie', adminCookies);
    expect(unsuspendRes.status).toBe(200);
    expect(unsuspendRes.body.status).toBe('active');

    const allowedLogin = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email, password: 'Password123!' });
    expect(allowedLogin.status).toBe(200);
  });

  it('404s suspending a non-existent user', async () => {
    const res = await request(app.server)
      .post(`/api/v0/admin/users/${randomUUID()}/suspend`)
      .set('Cookie', adminCookies);
    expect(res.status).toBe(404);
  });

  it('updates a user profile', async () => {
    const email = `update-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'Before', email, password: 'Password123!' });
    createdUserIds.push(createRes.body.id);

    const updateRes = await request(app.server)
      .patch(`/api/v0/admin/users/${createRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ name: 'After' });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.name).toBe('After');
  });

  it('rejects invalid input on update', async () => {
    const email = `invalid-update-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'Someone', email, password: 'Password123!' });
    createdUserIds.push(createRes.body.id);

    const res = await request(app.server)
      .patch(`/api/v0/admin/users/${createRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  it('rejects updating a user to an email already in use', async () => {
    const emailA = `conflict-a-${randomUUID()}@example.com`;
    const emailB = `conflict-b-${randomUUID()}@example.com`;
    const userA = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'A', email: emailA, password: 'Password123!' });
    const userB = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'B', email: emailB, password: 'Password123!' });
    createdUserIds.push(userA.body.id, userB.body.id);

    const res = await request(app.server)
      .patch(`/api/v0/admin/users/${userB.body.id}`)
      .set('Cookie', adminCookies)
      .send({ email: emailA });
    expect(res.status).toBe(409);
  });

  it('404s unsuspending a non-existent user', async () => {
    const res = await request(app.server)
      .post(`/api/v0/admin/users/${randomUUID()}/unsuspend`)
      .set('Cookie', adminCookies);
    expect(res.status).toBe(404);
  });

  it('404s updating a non-existent user', async () => {
    const res = await request(app.server)
      .patch(`/api/v0/admin/users/${randomUUID()}`)
      .set('Cookie', adminCookies)
      .send({ name: 'Nope' });
    expect(res.status).toBe(404);
  });

  it('deletes a user', async () => {
    const email = `delete-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'student', name: 'ToDelete', email, password: 'Password123!' });

    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/users/${createRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(204);

    const secondDelete = await request(app.server)
      .delete(`/api/v0/admin/users/${createRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(secondDelete.status).toBe(404);
  });

  it('rejects unauthenticated callers', async () => {
    const res = await request(app.server).get('/api/v0/admin/users');
    expect(res.status).toBe(401);
  });

  it('rejects non-admin callers', async () => {
    const email = `nonadmin-${randomUUID()}@example.com`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Not Admin', email, password: 'Password123!' });
    createdUserIds.push(createRes.body.id);

    const loginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email, password: 'Password123!' });
    const teacherCookies = loginRes.headers['set-cookie'] as unknown as string[];

    const res = await request(app.server).get('/api/v0/admin/users').set('Cookie', teacherCookies);
    expect(res.status).toBe(403);
  });
});
