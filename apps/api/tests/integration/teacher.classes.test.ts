import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Teacher class & roster management (FR-005, FR-006)', () => {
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

  it('lets a teacher create, list, update, and delete their own class', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'ClassTeacher');
    createdUserIds.push(teacher.id);

    const createRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Algebra I' });
    expect(createRes.status).toBe(201);
    expect(createRes.body.teacherId).toBe(teacher.id);
    createdClassIds.push(createRes.body.id);

    const listRes = await request(app.server).get('/api/v0/teacher/classes').set('Cookie', teacher.cookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((c: { id: string }) => c.id === createRes.body.id)).toBe(true);

    const updateRes = await request(app.server)
      .patch(`/api/v0/teacher/classes/${createRes.body.id}`)
      .set('Cookie', teacher.cookies)
      .send({ name: 'Algebra II' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.name).toBe('Algebra II');

    const deleteRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${createRes.body.id}`)
      .set('Cookie', teacher.cookies);
    expect(deleteRes.status).toBe(204);
    createdClassIds.splice(createdClassIds.indexOf(createRes.body.id), 1);
  });

  it("rejects a teacher managing another teacher's class", async () => {
    const teacherA = await createUserViaAdmin(app, adminCookies, 'teacher', 'OwnerTeacher');
    const teacherB = await createUserViaAdmin(app, adminCookies, 'teacher', 'OtherTeacher');
    createdUserIds.push(teacherA.id, teacherB.id);

    const createRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacherA.cookies)
      .send({ name: 'Owned Class' });
    createdClassIds.push(createRes.body.id);

    const updateRes = await request(app.server)
      .patch(`/api/v0/teacher/classes/${createRes.body.id}`)
      .set('Cookie', teacherB.cookies)
      .send({ name: 'Hijacked' });
    expect(updateRes.status).toBe(404);

    const deleteRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${createRes.body.id}`)
      .set('Cookie', teacherB.cookies);
    expect(deleteRes.status).toBe(404);

    const rosterRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${createRes.body.id}/students`)
      .set('Cookie', teacherB.cookies);
    expect(rosterRes.status).toBe(404);

    const addRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${createRes.body.id}/students`)
      .set('Cookie', teacherB.cookies)
      .send({ studentId: teacherB.id });
    expect(addRes.status).toBe(404);

    const removeRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${createRes.body.id}/students/${teacherB.id}`)
      .set('Cookie', teacherB.cookies);
    expect(removeRes.status).toBe(404);
  });

  it('adds and removes a student from the roster', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'RosterTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'RosterStudent');
    createdUserIds.push(teacher.id, student.id);

    const studentsRes = await request(app.server)
      .get('/api/v0/teacher/students')
      .set('Cookie', teacher.cookies);
    expect(studentsRes.status).toBe(200);
    expect(studentsRes.body.some((s: { id: string }) => s.id === student.id)).toBe(true);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Roster Class' });
    createdClassIds.push(classRes.body.id);

    const addRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });
    expect(addRes.status).toBe(201);

    const enrollment = await getDb()
      .selectFrom('enrollments')
      .select('id')
      .where('class_id', '=', classRes.body.id)
      .where('student_id', '=', student.id)
      .executeTakeFirst();
    expect(enrollment).toBeTruthy();

    const rosterRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies);
    expect(rosterRes.status).toBe(200);
    expect(rosterRes.body.map((s: { id: string }) => s.id)).toEqual([student.id]);

    const removeRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${classRes.body.id}/students/${student.id}`)
      .set('Cookie', teacher.cookies);
    expect(removeRes.status).toBe(204);

    const goneEnrollment = await getDb()
      .selectFrom('enrollments')
      .select('id')
      .where('class_id', '=', classRes.body.id)
      .where('student_id', '=', student.id)
      .executeTakeFirst();
    expect(goneEnrollment).toBeUndefined();
  });

  it('404s adding a non-existent student to a class', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'NoStudentTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Empty Roster Class' });
    createdClassIds.push(classRes.body.id);

    const addRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: '00000000-0000-0000-0000-000000000000' });
    expect(addRes.status).toBe(404);
  });

  it('rejects invalid input on create, update, and add-student', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'InvalidInputTeacher');
    createdUserIds.push(teacher.id);

    const createRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: '' });
    expect(createRes.status).toBe(400);

    const validClassRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Valid Class' });
    createdClassIds.push(validClassRes.body.id);

    const updateRes = await request(app.server)
      .patch(`/api/v0/teacher/classes/${validClassRes.body.id}`)
      .set('Cookie', teacher.cookies)
      .send({ name: '' });
    expect(updateRes.status).toBe(400);

    const addRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${validClassRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: 'not-a-uuid' });
    expect(addRes.status).toBe(400);
  });

  it('rejects unauthenticated and non-teacher callers', async () => {
    const noAuth = await request(app.server).get('/api/v0/teacher/classes');
    expect(noAuth.status).toBe(401);

    const student = await createUserViaAdmin(app, adminCookies, 'student', 'NonTeacherCaller');
    createdUserIds.push(student.id);
    const forbidden = await request(app.server).get('/api/v0/teacher/classes').set('Cookie', student.cookies);
    expect(forbidden.status).toBe(403);
  });
});
