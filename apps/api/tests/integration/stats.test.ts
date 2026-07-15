import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { invalidateStatsCache, getRedis } from '../../src/plugins/redis.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('School Statistics API (FR-014, FR-015)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdUserIds: string[] = [];
  const createdClassIds: string[] = [];

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    adminCookies = await loginAsSeedAdmin(app);
  });

  beforeEach(async () => {
    await invalidateStatsCache();
  });

  afterAll(async () => {
    if (createdClassIds.length > 0) {
      await getDb().deleteFrom('classes').where('id', 'in', createdClassIds).execute();
    }
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await invalidateStatsCache();
    await app.close();
    await getDb().destroy();
    getRedis().disconnect();
  });

  it('returns the overall and per-class average grade matching the underlying data', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'StatsTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'StatsStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Stats Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Stats Assignment' });

    const submissionRes = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'answer' });

    await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionRes.body.id}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 80 });

    const classAvgRes = await request(app.server)
      .get(`/api/v0/stats/average-grades/${classRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(classAvgRes.status).toBe(200);
    expect(classAvgRes.body.average).toBe(80);

    const manualAvg = await getDb()
      .selectFrom('grades')
      .select((eb) => eb.fn.avg<string>('score').as('avg'))
      .executeTakeFirst();
    const overallRes = await request(app.server)
      .get('/api/v0/stats/average-grades')
      .set('Cookie', adminCookies);
    expect(overallRes.status).toBe(200);
    expect(overallRes.body.average).toBeCloseTo(Number(manualAvg?.avg), 5);
  });

  it('returns an empty/zero result for a class with no graded submissions (Edge Case), and 404 for a non-existent class', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'EmptyStatsTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Ungraded Class' });
    createdClassIds.push(classRes.body.id);

    const res = await request(app.server)
      .get(`/api/v0/stats/average-grades/${classRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(res.status).toBe(200);
    expect(res.body.average).toBeNull();

    const notFoundRes = await request(app.server)
      .get('/api/v0/stats/average-grades/00000000-0000-0000-0000-000000000000')
      .set('Cookie', adminCookies);
    expect(notFoundRes.status).toBe(404);
  });

  it('lists teacher names, student names, classes, and a class roster', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'ListedTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'ListedStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Listed Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const teacherNamesRes = await request(app.server)
      .get('/api/v0/stats/teacher-names')
      .set('Cookie', adminCookies);
    expect(teacherNamesRes.status).toBe(200);
    expect(teacherNamesRes.body).toContain('ListedTeacher teacher');

    const studentNamesRes = await request(app.server)
      .get('/api/v0/stats/student-names')
      .set('Cookie', adminCookies);
    expect(studentNamesRes.body).toContain('ListedStudent student');

    const classesRes = await request(app.server).get('/api/v0/stats/classes').set('Cookie', adminCookies);
    expect(classesRes.body.some((c: { id: string }) => c.id === classRes.body.id)).toBe(true);

    const rosterRes = await request(app.server)
      .get(`/api/v0/stats/classes/${classRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(rosterRes.status).toBe(200);
    expect(rosterRes.body.map((s: { id: string }) => s.id)).toEqual([student.id]);

    const rosterNotFoundRes = await request(app.server)
      .get('/api/v0/stats/classes/00000000-0000-0000-0000-000000000000')
      .set('Cookie', adminCookies);
    expect(rosterNotFoundRes.status).toBe(404);
  });

  it('requires authentication for every stats endpoint', async () => {
    const endpoints = [
      '/api/v0/stats/average-grades',
      '/api/v0/stats/teacher-names',
      '/api/v0/stats/student-names',
      '/api/v0/stats/classes',
    ];
    for (const endpoint of endpoints) {
      const res = await request(app.server).get(endpoint);
      expect(res.status).toBe(401);
    }
  });

  it('is accessible to teacher and student roles too, not just admin', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'AccessTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'AccessStudent');
    createdUserIds.push(teacher.id, student.id);

    const teacherRes = await request(app.server)
      .get('/api/v0/stats/classes')
      .set('Cookie', teacher.cookies);
    expect(teacherRes.status).toBe(200);

    const studentRes = await request(app.server)
      .get('/api/v0/stats/classes')
      .set('Cookie', student.cookies);
    expect(studentRes.status).toBe(200);
  });
});
