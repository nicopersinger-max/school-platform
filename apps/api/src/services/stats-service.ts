import type { Class, User } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { toPublicClass } from './class-service.js';
import { toPublicUser } from '../lib/user-mapper.js';

export class ClassNotFoundError extends Error {}

function parseAvg(raw: string | null): number | null {
  return raw === null ? null : Number(raw);
}

export async function averageGradeOverall(): Promise<number | null> {
  const row = await getDb()
    .selectFrom('grades')
    .select((eb) => eb.fn.avg<string>('score').as('avg'))
    .executeTakeFirstOrThrow();
  return parseAvg(row.avg);
}

export async function averageGradeForClass(classId: string): Promise<number | null> {
  const cls = await getDb().selectFrom('classes').select('id').where('id', '=', classId).executeTakeFirst();
  if (!cls) throw new ClassNotFoundError('Class not found');

  const row = await getDb()
    .selectFrom('grades')
    .innerJoin('submissions', 'submissions.id', 'grades.submission_id')
    .innerJoin('assignments', 'assignments.id', 'submissions.assignment_id')
    .select((eb) => eb.fn.avg<string>('grades.score').as('avg'))
    .where('assignments.class_id', '=', classId)
    .executeTakeFirstOrThrow();
  return parseAvg(row.avg);
}

export async function listTeacherNames(): Promise<string[]> {
  const rows = await getDb()
    .selectFrom('users')
    .select('name')
    .where('role', '=', 'teacher')
    .orderBy('name', 'asc')
    .execute();
  return rows.map((r) => r.name);
}

export async function listStudentNames(): Promise<string[]> {
  const rows = await getDb()
    .selectFrom('users')
    .select('name')
    .where('role', '=', 'student')
    .orderBy('name', 'asc')
    .execute();
  return rows.map((r) => r.name);
}

export async function listAllClasses(): Promise<Class[]> {
  const rows = await getDb()
    .selectFrom('classes')
    .select(['id', 'teacher_id', 'name', 'description'])
    .orderBy('name', 'asc')
    .execute();
  return rows.map(toPublicClass);
}

export async function listClassRoster(classId: string): Promise<User[]> {
  const cls = await getDb().selectFrom('classes').select('id').where('id', '=', classId).executeTakeFirst();
  if (!cls) throw new ClassNotFoundError('Class not found');

  const rows = await getDb()
    .selectFrom('enrollments')
    .innerJoin('users', 'users.id', 'enrollments.student_id')
    .select([
      'users.id as id',
      'users.role as role',
      'users.name as name',
      'users.email as email',
      'users.status as status',
      'users.teacher_group_id as teacher_group_id',
    ])
    .where('enrollments.class_id', '=', classId)
    .orderBy('users.name', 'asc')
    .execute();
  return rows.map(toPublicUser);
}
