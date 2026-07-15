import type { FastifyInstance } from 'fastify';
import { requireRole } from '../../plugins/rbac.js';
import { getCachedStats, setCachedStats } from '../../plugins/redis.js';
import {
  ClassNotFoundError,
  averageGradeForClass,
  averageGradeOverall,
  listAllClasses,
  listClassRoster,
  listStudentNames,
  listTeacherNames,
} from '../../services/stats-service.js';

const ANY_ROLE = ['admin', 'teacher', 'student'] as const;

async function cached<T>(key: string, compute: () => Promise<T>): Promise<T> {
  const hit = await getCachedStats<T>(key);
  if (hit !== undefined) return hit;
  const value = await compute();
  await setCachedStats(key, value);
  return value;
}

export default async function statsRoute(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/v0/stats/average-grades',
    { preHandler: requireRole(...ANY_ROLE) },
    async () => {
      const average = await cached('stats:average-grades', averageGradeOverall);
      return { average };
    }
  );

  app.get(
    '/api/v0/stats/average-grades/:id',
    { preHandler: requireRole(...ANY_ROLE) },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const average = await cached(`stats:average-grades:${id}`, () => averageGradeForClass(id));
        return reply.send({ average });
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );

  app.get(
    '/api/v0/stats/teacher-names',
    { preHandler: requireRole(...ANY_ROLE) },
    async () => cached('stats:teacher-names', listTeacherNames)
  );

  app.get(
    '/api/v0/stats/student-names',
    { preHandler: requireRole(...ANY_ROLE) },
    async () => cached('stats:student-names', listStudentNames)
  );

  app.get(
    '/api/v0/stats/classes',
    { preHandler: requireRole(...ANY_ROLE) },
    async () => cached('stats:classes', listAllClasses)
  );

  app.get(
    '/api/v0/stats/classes/:id',
    { preHandler: requireRole(...ANY_ROLE) },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const roster = await cached(`stats:classes:${id}`, () => listClassRoster(id));
        return reply.send(roster);
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );
}
