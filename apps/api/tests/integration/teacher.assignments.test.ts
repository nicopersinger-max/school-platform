import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Teacher assignment publishing (FR-007)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdUserIds: string[] = [];
  const createdClassIds: string[] = [];

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    adminCookies = await loginAsSeedAdmin(app);
  });

  afterAll(async () => {
    if (createdClassIds.length > 0) {
      await getDb().deleteFrom('classes').where('id', 'in', createdClassIds).execute();
    }
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await app.close();
    await getDb().destroy();
  });

  it('publishes an assignment immediately, with no draft state', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'AssignTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'History' });
    createdClassIds.push(classRes.body.id);

    const createRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Essay 1', instructions: 'Write about the Renaissance' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.title).toBe('Essay 1');
    expect(createRes.body.publishedAt).toBeTruthy();

    const listRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((a: { id: string }) => a.id === createRes.body.id)).toBe(true);
  });

  it("404s publishing to another teacher's class", async () => {
    const owner = await createUserViaAdmin(app, adminCookies, 'teacher', 'AssignOwner');
    const intruder = await createUserViaAdmin(app, adminCookies, 'teacher', 'AssignIntruder');
    createdUserIds.push(owner.id, intruder.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', owner.cookies)
      .send({ name: 'Owned History' });
    createdClassIds.push(classRes.body.id);

    const createRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', intruder.cookies)
      .send({ title: 'Hijack' });
    expect(createRes.status).toBe(404);

    const listRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', intruder.cookies);
    expect(listRes.status).toBe(404);
  });

  it('rejects invalid input', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'InvalidAssignTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Invalid Class' });
    createdClassIds.push(classRes.body.id);

    const res = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: '' });
    expect(res.status).toBe(400);
  });
});
