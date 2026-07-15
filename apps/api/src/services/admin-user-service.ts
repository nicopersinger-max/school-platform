import type { CreateUserInput, UpdateUserInput, User } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { hashPassword } from '../lib/password.js';
import { toPublicUser } from '../lib/user-mapper.js';
import { isUniqueViolation } from '../lib/db-errors.js';

const USER_COLUMNS = ['id', 'role', 'name', 'email', 'status', 'teacher_group_id'] as const;

export class EmailInUseError extends Error {}
export class UserNotFoundError extends Error {}

export async function listUsers(): Promise<User[]> {
  const rows = await getDb()
    .selectFrom('users')
    .select(USER_COLUMNS)
    .where('role', 'in', ['teacher', 'student'])
    .orderBy('created_at', 'asc')
    .execute();
  return rows.map(toPublicUser);
}

export async function createUser(input: CreateUserInput): Promise<User> {
  const passwordHash = await hashPassword(input.password);

  try {
    const row = await getDb()
      .insertInto('users')
      .values({
        role: input.role,
        name: input.name,
        email: input.email,
        password_hash: passwordHash,
        status: 'active',
      })
      .returning(USER_COLUMNS)
      .executeTakeFirstOrThrow();

    return toPublicUser(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw new EmailInUseError('Email already in use');
    throw err;
  }
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<User> {
  try {
    const row = await getDb()
      .updateTable('users')
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.teacherGroupId !== undefined ? { teacher_group_id: input.teacherGroupId } : {}),
        updated_at: new Date().toISOString(),
      })
      .where('id', '=', id)
      .where('role', 'in', ['teacher', 'student'])
      .returning(USER_COLUMNS)
      .executeTakeFirst();

    if (!row) throw new UserNotFoundError('User not found');
    return toPublicUser(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw new EmailInUseError('Email already in use');
    throw err;
  }
}

export async function deleteUser(id: string): Promise<void> {
  const result = await getDb()
    .deleteFrom('users')
    .where('id', '=', id)
    .where('role', 'in', ['teacher', 'student'])
    .executeTakeFirst();

  if (result.numDeletedRows === 0n) throw new UserNotFoundError('User not found');
}

async function setSuspension(id: string, status: 'active' | 'suspended'): Promise<User> {
  const row = await getDb()
    .updateTable('users')
    .set({ status, updated_at: new Date().toISOString() })
    .where('id', '=', id)
    .where('role', 'in', ['teacher', 'student'])
    .returning(USER_COLUMNS)
    .executeTakeFirst();

  if (!row) throw new UserNotFoundError('User not found');
  return toPublicUser(row);
}

export function suspendUser(id: string): Promise<User> {
  return setSuspension(id, 'suspended');
}

export function unsuspendUser(id: string): Promise<User> {
  return setSuspension(id, 'active');
}
