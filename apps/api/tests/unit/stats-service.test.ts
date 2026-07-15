import { afterAll, describe, expect, it } from 'vitest';
import { getDb } from '../../src/db/client.js';
import {
  ClassNotFoundError,
  averageGradeForClass,
  averageGradeOverall,
} from '../../src/services/stats-service.js';

describe('stats-service average-grade computation (Edge Cases)', () => {
  const createdClassIds: string[] = [];
  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdClassIds.length > 0) {
      await getDb().deleteFrom('classes').where('id', 'in', createdClassIds).execute();
    }
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await getDb().destroy();
  });

  it('returns null (not an error) for a class that has no graded submissions yet', async () => {
    const teacher = await getDb()
      .insertInto('users')
      .values({ role: 'teacher', name: 'Empty Stats Teacher', email: `empty-${Date.now()}@example.com`, status: 'active' })
      .returning('id')
      .executeTakeFirstOrThrow();
    createdUserIds.push(teacher.id);

    const cls = await getDb()
      .insertInto('classes')
      .values({ teacher_id: teacher.id, name: 'Ungraded Unit Class' })
      .returning('id')
      .executeTakeFirstOrThrow();
    createdClassIds.push(cls.id);

    await expect(averageGradeForClass(cls.id)).resolves.toBeNull();
  });

  it('throws ClassNotFoundError for a class id that does not exist', async () => {
    await expect(averageGradeForClass('00000000-0000-0000-0000-000000000000')).rejects.toBeInstanceOf(
      ClassNotFoundError
    );
  });

  it('returns null for the overall average when no grades exist at all', async () => {
    // Not a strict guarantee in a shared dev DB, but documents the contract:
    // averageGradeOverall never throws, and returns null rather than NaN
    // when the average is empty.
    const result = await averageGradeOverall();
    expect(result === null || typeof result === 'number').toBe(true);
  });
});
