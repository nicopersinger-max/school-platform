import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

describe('Teacher grading (FR-008)', () => {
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

  async function seedSubmission(teacherCookies: string[]) {
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'GradeStudent');
    createdUserIds.push(student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacherCookies)
      .send({ name: 'Grading Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacherCookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacherCookies)
      .send({ title: 'Quiz 1' });

    const submission = await getDb()
      .insertInto('submissions')
      .values({
        assignment_id: assignmentRes.body.id,
        student_id: student.id,
        body: 'My answer',
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    return { assignmentId: assignmentRes.body.id, submissionId: submission.id };
  }

  it('grades a submission with a percentage score and feedback', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'GradingTeacher');
    createdUserIds.push(teacher.id);
    const { assignmentId, submissionId } = await seedSubmission(teacher.cookies);

    const listRes = await request(app.server)
      .get(`/api/v0/teacher/assignments/${assignmentId}/submissions`)
      .set('Cookie', teacher.cookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].grade).toBeNull();

    const gradeRes = await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionId}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 92, feedback: 'Great work!' });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.grade).toMatchObject({ score: 92, feedback: 'Great work!' });
  });

  it('rejects a score outside 0-100', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'BoundaryTeacher');
    createdUserIds.push(teacher.id);
    const { submissionId } = await seedSubmission(teacher.cookies);

    const res = await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionId}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 150 });
    expect(res.status).toBe(400);
  });

  it("404s grading another teacher's submission and listing another teacher's assignment submissions", async () => {
    const owner = await createUserViaAdmin(app, adminCookies, 'teacher', 'GradeOwner');
    const intruder = await createUserViaAdmin(app, adminCookies, 'teacher', 'GradeIntruder');
    createdUserIds.push(owner.id, intruder.id);
    const { assignmentId, submissionId } = await seedSubmission(owner.cookies);

    const res = await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionId}/grade`)
      .set('Cookie', intruder.cookies)
      .send({ score: 50 });
    expect(res.status).toBe(404);

    const listRes = await request(app.server)
      .get(`/api/v0/teacher/assignments/${assignmentId}/submissions`)
      .set('Cookie', intruder.cookies);
    expect(listRes.status).toBe(404);
  });

  it('re-grading updates the existing grade rather than duplicating it', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'RegradeTeacher');
    createdUserIds.push(teacher.id);
    const { submissionId } = await seedSubmission(teacher.cookies);

    await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionId}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 60 });

    const secondGrade = await request(app.server)
      .post(`/api/v0/teacher/submissions/${submissionId}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 85, feedback: 'Revised up' });
    expect(secondGrade.status).toBe(200);
    expect(secondGrade.body.grade.score).toBe(85);

    const gradeCount = await getDb()
      .selectFrom('grades')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('submission_id', '=', submissionId)
      .executeTakeFirstOrThrow();
    expect(Number(gradeCount.count)).toBe(1);
  });
});
