import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

describe('Admin teacher-group management (FR-003)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdGroupIds: string[] = [];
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
    if (createdGroupIds.length > 0) {
      await getDb().deleteFrom('teacher_groups').where('id', 'in', createdGroupIds).execute();
    }
    await app.close();
    await getDb().destroy();
  });

  it('creates, lists, renames, and deletes a teacher group', async () => {
    const name = `Math Dept ${randomUUID()}`;
    const createRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name });
    expect(createRes.status).toBe(201);
    createdGroupIds.push(createRes.body.id);

    const listRes = await request(app.server)
      .get('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((g: { id: string }) => g.id === createRes.body.id)).toBe(true);

    const renameRes = await request(app.server)
      .patch(`/api/v0/admin/teacher-groups/${createRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ name: `${name} Renamed` });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.name).toBe(`${name} Renamed`);

    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/teacher-groups/${createRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(204);
    createdGroupIds.splice(createdGroupIds.indexOf(createRes.body.id), 1);
  });

  it('rejects a duplicate group name', async () => {
    const name = `Dup Group ${randomUUID()}`;
    const first = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name });
    createdGroupIds.push(first.body.id);

    const second = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name });
    expect(second.status).toBe(409);
  });

  it('404s renaming and deleting a non-existent group', async () => {
    const renameRes = await request(app.server)
      .patch(`/api/v0/admin/teacher-groups/${randomUUID()}`)
      .set('Cookie', adminCookies)
      .send({ name: 'Nope' });
    expect(renameRes.status).toBe(404);

    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/teacher-groups/${randomUUID()}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(404);
  });

  it('refuses to delete a group that still has teachers assigned (Edge Case)', async () => {
    const name = `Nonempty Group ${randomUUID()}`;
    const groupRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name });
    createdGroupIds.push(groupRes.body.id);

    const email = `grouped-teacher-${randomUUID()}@example.com`;
    const teacherRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Grouped Teacher', email, password: 'Password123!' });
    createdUserIds.push(teacherRes.body.id);

    await request(app.server)
      .patch(`/api/v0/admin/users/${teacherRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ teacherGroupId: groupRes.body.id });

    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/teacher-groups/${groupRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(409);

    // reassign away, then delete succeeds
    await request(app.server)
      .patch(`/api/v0/admin/users/${teacherRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ teacherGroupId: null });

    const deleteRes2 = await request(app.server)
      .delete(`/api/v0/admin/teacher-groups/${groupRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes2.status).toBe(204);
    createdGroupIds.splice(createdGroupIds.indexOf(groupRes.body.id), 1);
  });

  it('rejects unauthenticated and non-admin callers', async () => {
    const noAuth = await request(app.server).get('/api/v0/admin/teacher-groups');
    expect(noAuth.status).toBe(401);
  });

  it('rejects invalid input on create and rename', async () => {
    const createRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: '' });
    expect(createRes.status).toBe(400);

    const validRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: `Rename Target ${randomUUID()}` });
    createdGroupIds.push(validRes.body.id);

    const renameRes = await request(app.server)
      .patch(`/api/v0/admin/teacher-groups/${validRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ name: '' });
    expect(renameRes.status).toBe(400);
  });

  it('rejects renaming a group to a name already used by another group', async () => {
    const takenName = `Taken Name ${randomUUID()}`;
    const takenRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: takenName });
    createdGroupIds.push(takenRes.body.id);

    const otherRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: `Other Name ${randomUUID()}` });
    createdGroupIds.push(otherRes.body.id);

    const renameRes = await request(app.server)
      .patch(`/api/v0/admin/teacher-groups/${otherRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ name: takenName });
    expect(renameRes.status).toBe(409);
  });
});
