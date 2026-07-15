import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Student submissions (FR-010, Edge Cases)', () => {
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

  it('submits and resubmits (before grading) text work for a published assignment', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'SubmitTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'SubmitStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Chemistry' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Lab Report' });

    const submitRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'First draft' });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.body).toBe('First draft');

    const resubmitRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'Revised draft' });
    expect(resubmitRes.status).toBe(201);
    expect(resubmitRes.body.body).toBe('Revised draft');
    expect(resubmitRes.body.id).toBe(submitRes.body.id);

    const count = await getDb()
      .selectFrom('submissions')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('assignment_id', '=', assignmentRes.body.id)
      .where('student_id', '=', student.id)
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(1);
  });

  it('rejects a submission for an assignment in a class the student is not enrolled in (Edge Case)', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'NotEnrolledTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'NotEnrolledStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Physics' });
    createdClassIds.push(classRes.body.id);

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Momentum Problem Set' });

    const submitRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'Trying anyway' });
    expect(submitRes.status).toBe(403);
  });

  it('rejects an unenrolled student even after being removed from the class', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'RemovedTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'RemovedStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Removed Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Assignment After Removal' });

    await request(app.server)
      .delete(`/api/v0/teacher/classes/${classRes.body.id}/students/${student.id}`)
      .set('Cookie', teacher.cookies);

    const submitRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'Should be rejected' });
    expect(submitRes.status).toBe(403);
  });

  it('rejects invalid input', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'InvalidSubmitTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'InvalidSubmitStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Invalid Submit Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Empty Body Test' });

    const res = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: '' });
    expect(res.status).toBe(400);
  });
});
