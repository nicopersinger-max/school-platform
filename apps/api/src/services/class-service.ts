import type { Class, CreateClassInput, User } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { toPublicUser } from '../lib/user-mapper.js';

export class ClassNotFoundError extends Error {}
export class StudentNotFoundError extends Error {}

export async function listAllStudents(): Promise<User[]> {
  const rows = await getDb()
    .selectFrom('users')
    .select(['id', 'role', 'name', 'email', 'status', 'teacher_group_id'])
    .where('role', '=', 'student')
    .where('status', '=', 'active')
    .orderBy('name', 'asc')
    .execute();
  return rows.map(toPublicUser);
}

const CLASS_COLUMNS = ['id', 'teacher_id', 'name', 'description'] as const;

export function toPublicClass(row: {
  id: string;
  teacher_id: string;
  name: string;
  description: string | null;
}): Class {
  return { id: row.id, teacherId: row.teacher_id, name: row.name, description: row.description };
}

export async function listClassesForTeacher(teacherId: string): Promise<Class[]> {
  const rows = await getDb()
    .selectFrom('classes')
    .select(CLASS_COLUMNS)
    .where('teacher_id', '=', teacherId)
    .orderBy('created_at', 'asc')
    .execute();
  return rows.map(toPublicClass);
}

export async function createClass(teacherId: string, input: CreateClassInput): Promise<Class> {
  const row = await getDb()
    .insertInto('classes')
    .values({
      teacher_id: teacherId,
      name: input.name,
      description: input.description ?? null,
    })
    .returning(CLASS_COLUMNS)
    .executeTakeFirstOrThrow();
  return toPublicClass(row);
}

async function assertOwnedClass(classId: string, teacherId: string): Promise<void> {
  const row = await getDb()
    .selectFrom('classes')
    .select('id')
    .where('id', '=', classId)
    .where('teacher_id', '=', teacherId)
    .executeTakeFirst();
  if (!row) throw new ClassNotFoundError('Class not found');
}

export async function updateClass(
  classId: string,
  teacherId: string,
  input: CreateClassInput
): Promise<Class> {
  const row = await getDb()
    .updateTable('classes')
    .set({
      name: input.name,
      description: input.description ?? null,
      updated_at: new Date().toISOString(),
    })
    .where('id', '=', classId)
    .where('teacher_id', '=', teacherId)
    .returning(CLASS_COLUMNS)
    .executeTakeFirst();
  if (!row) throw new ClassNotFoundError('Class not found');
  return toPublicClass(row);
}

export async function deleteClass(classId: string, teacherId: string): Promise<void> {
  const result = await getDb()
    .deleteFrom('classes')
    .where('id', '=', classId)
    .where('teacher_id', '=', teacherId)
    .executeTakeFirst();
  if (result.numDeletedRows === 0n) throw new ClassNotFoundError('Class not found');
}

export async function addStudentToClass(
  classId: string,
  teacherId: string,
  studentId: string
): Promise<void> {
  await assertOwnedClass(classId, teacherId);

  const student = await getDb()
    .selectFrom('users')
    .select('id')
    .where('id', '=', studentId)
    .where('role', '=', 'student')
    .executeTakeFirst();
  if (!student) throw new StudentNotFoundError('Student not found');

  await getDb()
    .insertInto('enrollments')
    .values({ class_id: classId, student_id: studentId })
    .onConflict((oc) => oc.columns(['class_id', 'student_id']).doNothing())
    .execute();
}

export async function listRosterForClass(classId: string, teacherId: string): Promise<User[]> {
  await assertOwnedClass(classId, teacherId);

  const rows = await getDb()
    .selectFrom('enrollments')
    .innerJoin('users', 'users.id', 'enrollments.student_id')
    .select(['users.id as id', 'users.role as role', 'users.name as name', 'users.email as email', 'users.status as status', 'users.teacher_group_id as teacher_group_id'])
    .where('enrollments.class_id', '=', classId)
    .orderBy('users.name', 'asc')
    .execute();
  return rows.map(toPublicUser);
}

export async function removeStudentFromClass(
  classId: string,
  teacherId: string,
  studentId: string
): Promise<void> {
  await assertOwnedClass(classId, teacherId);

  await getDb()
    .deleteFrom('enrollments')
    .where('class_id', '=', classId)
    .where('student_id', '=', studentId)
    .execute();
}
