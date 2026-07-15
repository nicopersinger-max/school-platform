import type { Assignment, CreateAssignmentInput } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { ClassNotFoundError } from './class-service.js';

export class AssignmentNotFoundError extends Error {}

const ASSIGNMENT_COLUMNS = ['id', 'class_id', 'title', 'instructions', 'published_at'] as const;

export function toPublicAssignment(row: {
  id: string;
  class_id: string;
  title: string;
  instructions: string | null;
  published_at: Date;
}): Assignment {
  return {
    id: row.id,
    classId: row.class_id,
    title: row.title,
    instructions: row.instructions,
    publishedAt: row.published_at.toISOString(),
  };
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

export async function listAssignmentsForClass(classId: string, teacherId: string): Promise<Assignment[]> {
  await assertOwnedClass(classId, teacherId);

  const rows = await getDb()
    .selectFrom('assignments')
    .select(ASSIGNMENT_COLUMNS)
    .where('class_id', '=', classId)
    .orderBy('created_at', 'asc')
    .execute();
  return rows.map(toPublicAssignment);
}

export async function createAssignment(
  classId: string,
  teacherId: string,
  input: CreateAssignmentInput
): Promise<Assignment> {
  await assertOwnedClass(classId, teacherId);

  const row = await getDb()
    .insertInto('assignments')
    .values({
      class_id: classId,
      title: input.title,
      instructions: input.instructions ?? null,
    })
    .returning(ASSIGNMENT_COLUMNS)
    .executeTakeFirstOrThrow();

  return toPublicAssignment(row);
}
