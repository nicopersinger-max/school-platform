import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';

// Each mocked function defaults to its real implementation (so fixture
// setup elsewhere in this file still works for real) and is overridden
// with `.mockRejectedValueOnce(...)` in the one test that needs to force
// the route's "unexpected error" passthrough branch (`throw err;`).

vi.mock('../../src/services/admin-user-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/admin-user-service.js')>();
  return {
    ...actual,
    createUser: vi.fn(actual.createUser),
    updateUser: vi.fn(actual.updateUser),
    deleteUser: vi.fn(actual.deleteUser),
    suspendUser: vi.fn(actual.suspendUser),
    unsuspendUser: vi.fn(actual.unsuspendUser),
  };
});

vi.mock('../../src/services/teacher-group-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/teacher-group-service.js')>();
  return {
    ...actual,
    createTeacherGroup: vi.fn(actual.createTeacherGroup),
    renameTeacherGroup: vi.fn(actual.renameTeacherGroup),
    deleteTeacherGroup: vi.fn(actual.deleteTeacherGroup),
  };
});

vi.mock('../../src/services/class-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/class-service.js')>();
  return {
    ...actual,
    updateClass: vi.fn(actual.updateClass),
    deleteClass: vi.fn(actual.deleteClass),
    listRosterForClass: vi.fn(actual.listRosterForClass),
    addStudentToClass: vi.fn(actual.addStudentToClass),
    removeStudentFromClass: vi.fn(actual.removeStudentFromClass),
  };
});

vi.mock('../../src/services/assignment-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/assignment-service.js')>();
  return {
    ...actual,
    listAssignmentsForClass: vi.fn(actual.listAssignmentsForClass),
    createAssignment: vi.fn(actual.createAssignment),
  };
});

vi.mock('../../src/services/grading-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/grading-service.js')>();
  return {
    ...actual,
    listSubmissionsForAssignment: vi.fn(actual.listSubmissionsForAssignment),
    gradeSubmission: vi.fn(actual.gradeSubmission),
  };
});

vi.mock('../../src/services/student-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/student-service.js')>();
  return {
    ...actual,
    submitAssignment: vi.fn(actual.submitAssignment),
  };
});

vi.mock('../../src/services/stats-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/stats-service.js')>();
  return {
    ...actual,
    averageGradeForClass: vi.fn(actual.averageGradeForClass),
    listClassRoster: vi.fn(actual.listClassRoster),
  };
});

vi.mock('../../src/services/chatbot-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/services/chatbot-service.js')>();
  return {
    ...actual,
    answerQuestion: vi.fn(actual.answerQuestion),
  };
});

const { createUser, updateUser, deleteUser, suspendUser, unsuspendUser } = await import(
  '../../src/services/admin-user-service.js'
);
const { createTeacherGroup, renameTeacherGroup, deleteTeacherGroup } = await import(
  '../../src/services/teacher-group-service.js'
);
const { updateClass, deleteClass, listRosterForClass, addStudentToClass, removeStudentFromClass } =
  await import('../../src/services/class-service.js');
const { listAssignmentsForClass, createAssignment } = await import('../../src/services/assignment-service.js');
const { listSubmissionsForAssignment, gradeSubmission } = await import('../../src/services/grading-service.js');
const { submitAssignment } = await import('../../src/services/student-service.js');
const { averageGradeForClass, listClassRoster } = await import('../../src/services/stats-service.js');
const { answerQuestion } = await import('../../src/services/chatbot-service.js');

const { buildApp } = await import('../../src/app.js');
const { getDb } = await import('../../src/db/client.js');
const { createUserViaAdmin, loginAsSeedAdmin } = await import('../helpers/fixtures.js');

describe('Route error passthrough (unexpected service errors -> 500)', () => {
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

  it('admin user routes return 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughTeacher');
    createdUserIds.push(teacher.id);

    vi.mocked(createUser).mockRejectedValueOnce(new Error('boom'));
    const createRes = await request(app.server)
      .post('/api/v0/admin/users')
      .set('Cookie', adminCookies)
      .send({ role: 'teacher', name: 'Boom', email: `boom-${Date.now()}@example.com`, password: 'Password123!' });
    expect(createRes.status).toBe(500);

    vi.mocked(updateUser).mockRejectedValueOnce(new Error('boom'));
    const updateRes = await request(app.server)
      .patch(`/api/v0/admin/users/${teacher.id}`)
      .set('Cookie', adminCookies)
      .send({ name: 'X' });
    expect(updateRes.status).toBe(500);

    vi.mocked(suspendUser).mockRejectedValueOnce(new Error('boom'));
    const suspendRes = await request(app.server)
      .post(`/api/v0/admin/users/${teacher.id}/suspend`)
      .set('Cookie', adminCookies);
    expect(suspendRes.status).toBe(500);

    vi.mocked(unsuspendUser).mockRejectedValueOnce(new Error('boom'));
    const unsuspendRes = await request(app.server)
      .post(`/api/v0/admin/users/${teacher.id}/unsuspend`)
      .set('Cookie', adminCookies);
    expect(unsuspendRes.status).toBe(500);

    vi.mocked(deleteUser).mockRejectedValueOnce(new Error('boom'));
    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/users/${teacher.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(500);
  });

  it('admin teacher-group routes return 500 on an unexpected service error', async () => {
    vi.mocked(createTeacherGroup).mockRejectedValueOnce(new Error('boom'));
    const createFailRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: `Boom Group ${Date.now()}` });
    expect(createFailRes.status).toBe(500);

    const groupRes = await request(app.server)
      .post('/api/v0/admin/teacher-groups')
      .set('Cookie', adminCookies)
      .send({ name: `Passthrough Group ${Date.now()}` });

    vi.mocked(renameTeacherGroup).mockRejectedValueOnce(new Error('boom'));
    const renameRes = await request(app.server)
      .patch(`/api/v0/admin/teacher-groups/${groupRes.body.id}`)
      .set('Cookie', adminCookies)
      .send({ name: 'New Name' });
    expect(renameRes.status).toBe(500);

    vi.mocked(deleteTeacherGroup).mockRejectedValueOnce(new Error('boom'));
    const deleteRes = await request(app.server)
      .delete(`/api/v0/admin/teacher-groups/${groupRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(deleteRes.status).toBe(500);

    await getDb().deleteFrom('teacher_groups').where('id', '=', groupRes.body.id).execute();
  });

  it('teacher class/roster routes return 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughClassTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'PassthroughClassStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Passthrough Class' });
    createdClassIds.push(classRes.body.id);

    vi.mocked(updateClass).mockRejectedValueOnce(new Error('boom'));
    const updateRes = await request(app.server)
      .patch(`/api/v0/teacher/classes/${classRes.body.id}`)
      .set('Cookie', teacher.cookies)
      .send({ name: 'Renamed' });
    expect(updateRes.status).toBe(500);

    vi.mocked(listRosterForClass).mockRejectedValueOnce(new Error('boom'));
    const rosterRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies);
    expect(rosterRes.status).toBe(500);

    vi.mocked(addStudentToClass).mockRejectedValueOnce(new Error('boom'));
    const addRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });
    expect(addRes.status).toBe(500);

    vi.mocked(removeStudentFromClass).mockRejectedValueOnce(new Error('boom'));
    const removeRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${classRes.body.id}/students/${student.id}`)
      .set('Cookie', teacher.cookies);
    expect(removeRes.status).toBe(500);

    vi.mocked(deleteClass).mockRejectedValueOnce(new Error('boom'));
    const deleteRes = await request(app.server)
      .delete(`/api/v0/teacher/classes/${classRes.body.id}`)
      .set('Cookie', teacher.cookies);
    expect(deleteRes.status).toBe(500);
  });

  it('teacher assignment routes return 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughAssignTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Passthrough Assign Class' });
    createdClassIds.push(classRes.body.id);

    vi.mocked(listAssignmentsForClass).mockRejectedValueOnce(new Error('boom'));
    const listRes = await request(app.server)
      .get(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies);
    expect(listRes.status).toBe(500);

    vi.mocked(createAssignment).mockRejectedValueOnce(new Error('boom'));
    const createRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Boom Assignment' });
    expect(createRes.status).toBe(500);
  });

  it('teacher grading routes return 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughGradeTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Passthrough Grade Class' });
    createdClassIds.push(classRes.body.id);

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Passthrough Assignment' });

    vi.mocked(listSubmissionsForAssignment).mockRejectedValueOnce(new Error('boom'));
    const listRes = await request(app.server)
      .get(`/api/v0/teacher/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', teacher.cookies);
    expect(listRes.status).toBe(500);

    const submission = await getDb()
      .insertInto('submissions')
      .values({ assignment_id: assignmentRes.body.id, student_id: teacher.id, body: 'x' })
      .returning(['id'])
      .executeTakeFirstOrThrow();

    vi.mocked(gradeSubmission).mockRejectedValueOnce(new Error('boom'));
    const gradeRes = await request(app.server)
      .post(`/api/v0/teacher/submissions/${submission.id}/grade`)
      .set('Cookie', teacher.cookies)
      .send({ score: 50 });
    expect(gradeRes.status).toBe(500);
  });

  it('student submission route returns 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughStudentTeacher');
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'PassthroughSubmitStudent');
    createdUserIds.push(teacher.id, student.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Passthrough Student Class' });
    createdClassIds.push(classRes.body.id);

    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/students`)
      .set('Cookie', teacher.cookies)
      .send({ studentId: student.id });

    const assignmentRes = await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Passthrough Student Assignment' });

    vi.mocked(submitAssignment).mockRejectedValueOnce(new Error('boom'));
    const res = await request(app.server)
      .post(`/api/v0/student/assignments/${assignmentRes.body.id}/submissions`)
      .set('Cookie', student.cookies)
      .send({ body: 'boom answer' });
    expect(res.status).toBe(500);
  });

  it('stats routes return 500 on an unexpected service error', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'PassthroughStatsTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Passthrough Stats Class' });
    createdClassIds.push(classRes.body.id);

    vi.mocked(averageGradeForClass).mockRejectedValueOnce(new Error('boom'));
    const avgRes = await request(app.server)
      .get(`/api/v0/stats/average-grades/${classRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(avgRes.status).toBe(500);

    vi.mocked(listClassRoster).mockRejectedValueOnce(new Error('boom'));
    const rosterRes = await request(app.server)
      .get(`/api/v0/stats/classes/${classRes.body.id}`)
      .set('Cookie', adminCookies);
    expect(rosterRes.status).toBe(500);
  });

  it('chatbot route returns 500 on an unexpected (non-ChatbotUnavailableError) error', async () => {
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'PassthroughChatbotStudent');
    createdUserIds.push(student.id);

    vi.mocked(answerQuestion).mockRejectedValueOnce(new Error('boom'));
    const res = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: 'Anything?' });
    expect(res.status).toBe(500);
  });
});
