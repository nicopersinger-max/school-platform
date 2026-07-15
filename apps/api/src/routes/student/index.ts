import type { FastifyInstance } from 'fastify';
import { createSubmissionInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import {
  NotEnrolledError,
  listAssignmentsForStudent,
  listClassesForStudent,
  listSubmissionsForStudent,
  submitAssignment,
} from '../../services/student-service.js';

export default async function studentRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/v0/student/classes', { preHandler: requireRole('student') }, async (request) => {
    return listClassesForStudent(request.user!.id);
  });

  app.get('/api/v0/student/assignments', { preHandler: requireRole('student') }, async (request) => {
    return listAssignmentsForStudent(request.user!.id);
  });

  app.get('/api/v0/student/submissions', { preHandler: requireRole('student') }, async (request) => {
    return listSubmissionsForStudent(request.user!.id);
  });

  app.post(
    '/api/v0/student/assignments/:id/submissions',
    { preHandler: requireRole('student') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = createSubmissionInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

      try {
        const submission = await submitAssignment(request.user!.id, id, parsed.data);
        return reply.code(201).send(submission);
      } catch (err) {
        if (err instanceof NotEnrolledError) return reply.code(403).send({ message: err.message });
        throw err;
      }
    }
  );
}
