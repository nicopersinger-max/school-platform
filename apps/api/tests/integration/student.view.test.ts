import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Student view of classes and assignments (FR-009)', () => {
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

  it('shows every class the student is enrolled in and every assignment published to them', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'ViewTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'ViewStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Biology' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Cell Structure Quiz' });

    const classesRes = await request(app.server)
      .get('/api/v0/student/classes')
      .set('Cookie', student.cookies);
    expect(classesRes.status).toBe(200);
    expect(classesRes.body.some((c: { id: string }) => c.id === classRes.body.id)).toBe(true);

    const assignmentsRes = await request(app.server)
      .get('/api/v0/student/assignments')
      .set('Cookie', student.cookies);
    expect(assignmentsRes.status).toBe(200);
    expect(assignmentsRes.body.some((a: { id: string }) => a.id === assignmentRes.body.id)).toBe(true);
  });

  it('does not show classes/assignments the student is not enrolled in', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'OtherViewTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'UnenrolledStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Not My Class' });
    createdClassIds.push(classRes.body.id);

    const classesRes = await request(app.server)
      .get('/api/v0/student/classes')
      .set('Cookie', student.cookies);
    expect(classesRes.body.some((c: { id: string }) => c.id === classRes.body.id)).toBe(false);
  });

  it('rejects unauthenticated and non-student callers', async () => {
    const noAuth = await request(app.server).get('/api/v0/student/classes');
    expect(noAuth.status).toBe(401);

    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'NonStudentCaller');
    createdUserIds.push(teacher.id);
    const forbidden = await request(app.server).get('/api/v0/student/classes').set('Cookie', teacher.cookies);
    expect(forbidden.status).toBe(403);
  });
});
