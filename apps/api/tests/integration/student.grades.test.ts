import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Student views own grades and feedback (FR-011)', () => {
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

  it('shows the grade and feedback once the teacher has graded a submission', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'GradeViewTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'GradeViewStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'English' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Book Report' });

    const submitRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'My book report' });

    const ungradedRes = await request(app.server)
      .get('/api/v0/student/submissions')
      .set('Cookie', student.cookies);
    expect(ungradedRes.body.find((s: { id: string }) => s.id === submitRes.body.id).grade).toBeNull();

    await request(app.server)
      .post(`/api/v0/teacher/submissions/${submitRes.body.id}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 78, feedback: 'Solid analysis, work on structure' });

    const gradedRes = await request(app.server)
      .get('/api/v0/student/submissions')
      .set('Cookie', student.cookies);
    expect(gradedRes.status).toBe(200);
    const graded = gradedRes.body.find((s: { id: string }) => s.id === submitRes.body.id);
    expect(graded.grade).toMatchObject({ score: 78, feedback: 'Solid analysis, work on structure' });
  });

  it("does not show another student's submissions", async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'IsolationTeacher');
    const studentA = await createUserViaAdmin(app, adminCookies, 'student', 'StudentA');
    const studentB = await createUserViaAdmin(app, adminCookies, 'student', 'StudentB');
    createdUserIds.push(teacher.id, studentA.id, studentB.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Shared Class' });
    createdClassIds.push(classRes.body.id);

    for (const student of [studentA, studentB]) {
      await request(app.server)
        .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
        .set('Cookie', teacher.cookies)
        .send({ studentId: student.id });
    }

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Shared Assignment' });

    const submitA = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', studentA.cookies)
      .send({ body: "Student A's answer" });

    const studentBSubmissions = await request(app.server)
      .get('/api/v0/student/submissions')
      .set('Cookie', studentB.cookies);
    expect(studentBSubmissions.body.some((s: { id: string }) => s.id === submitA.body.id)).toBe(false);
  });

  it('rejects unauthenticated callers', async () => {
    const res = await request(app.server).get('/api/v0/student/submissions');
    expect(res.status).toBe(401);
  });
});
