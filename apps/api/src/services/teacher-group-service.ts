import type { CreateTeacherGroupInput, TeacherGroup } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { isUniqueViolation } from '../lib/db-errors.js';

export class TeacherGroupNameInUseError extends Error {}
export class TeacherGroupNotFoundError extends Error {}
export class TeacherGroupNotEmptyError extends Error {}

function toPublicGroup(row: { id: string; name: string }): TeacherGroup {
  return { id: row.id, name: row.name };
}

export async function listTeacherGroups(): Promise<TeacherGroup[]> {
  const rows = await getDb()
    .selectFrom('teacher_groups')
    .select(['id', 'name'])
    .orderBy('name', 'asc')
    .execute();
  return rows.map(toPublicGroup);
}

export async function createTeacherGroup(input: CreateTeacherGroupInput): Promise<TeacherGroup> {
  try {
    const row = await getDb()
      .insertInto('teacher_groups')
      .values({ name: input.name })
      .returning(['id', 'name'])
      .executeTakeFirstOrThrow();
    return toPublicGroup(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw new TeacherGroupNameInUseError('Teacher group name already in use');
    throw err;
  }
}

export async function renameTeacherGroup(id: string, name: string): Promise<TeacherGroup> {
  try {
    const row = await getDb()
      .updateTable('teacher_groups')
      .set({ name, updated_at: new Date().toISOString() })
      .where('id', '=', id)
      .returning(['id', 'name'])
      .executeTakeFirst();
    if (!row) throw new TeacherGroupNotFoundError('Teacher group not found');
    return toPublicGroup(row);
  } catch (err) {
    if (err instanceof TeacherGroupNotFoundError) throw err;
    if (isUniqueViolation(err)) throw new TeacherGroupNameInUseError('Teacher group name already in use');
    throw err;
  }
}

export async function deleteTeacherGroup(id: string): Promise<void> {
  const memberCount = await getDb()
    .selectFrom('users')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('teacher_group_id', '=', id)
    .executeTakeFirstOrThrow();

  if (Number(memberCount.count) > 0) {
    throw new TeacherGroupNotEmptyError('Teacher group still has teachers assigned to it');
  }

  const result = await getDb().deleteFrom('teacher_groups').where('id', '=', id).executeTakeFirst();
  if (result.numDeletedRows === 0n) throw new TeacherGroupNotFoundError('Teacher group not found');
}
