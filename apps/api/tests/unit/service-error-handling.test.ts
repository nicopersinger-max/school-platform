import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { getDb } from '../../src/db/client.js';
import { createUser, EmailInUseError } from '../../src/services/admin-user-service.js';
import {
  createTeacherGroup,
  renameTeacherGroup,
  TeacherGroupNameInUseError,
  TeacherGroupNotFoundError,
} from '../../src/services/teacher-group-service.js';

// These exercise the "unexpected database error" fallthrough in each
// service's catch block — i.e. a real Postgres error that is deliberately
// NOT the specific constraint each function already translates into a
// domain error, proving that path doesn't misattribute it. Type bypasses
// (`as never`) are only for these tests: they simulate what a caller
// upstream of Zod validation could still send.
describe('service error-handling fallthrough (non-unique-violation DB errors propagate as-is)', () => {
  const createdUserIds: string[] = [];
  const createdGroupIds: string[] = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    if (createdGroupIds.length > 0) {
      await getDb().deleteFrom('teacher_groups').where('id', 'in', createdGroupIds).execute();
    }
    await getDb().destroy();
  });

  it('createUser propagates a non-unique-violation error (role CHECK constraint) as-is', async () => {
    const input = {
      role: 'not-a-real-role',
      name: 'Bad Role',
      email: `bad-role-${randomUUID()}@example.com`,
      password: 'Password123!',
    } as never;

    await expect(createUser(input)).rejects.not.toBeInstanceOf(EmailInUseError);
  });

  it('createTeacherGroup propagates a non-unique-violation error (NOT NULL constraint) as-is', async () => {
    await expect(createTeacherGroup({ name: null } as never)).rejects.not.toBeInstanceOf(
      TeacherGroupNameInUseError
    );
  });

  it('renameTeacherGroup propagates a non-unique-violation error (NOT NULL constraint) as-is', async () => {
    const group = await createTeacherGroup({ name: `Real Group ${randomUUID()}` });
    createdGroupIds.push(group.id);

    const err = await renameTeacherGroup(group.id, null as never).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(TeacherGroupNotFoundError);
    expect(err).not.toBeInstanceOf(TeacherGroupNameInUseError);
    expect(err).toBeInstanceOf(Error);
  });
});
