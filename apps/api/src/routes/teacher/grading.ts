import type { FastifyInstance } from 'fastify';
import { createGradeInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import { AssignmentNotFoundError } from '../../services/assignment-service.js';
import { SubmissionNotFoundError, gradeSubmission, listSubmissionsForAssignment } from '../../services/grading-service.js';

export default async function teacherGradingRoute(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/v0/teacher/assignments/:id/submissions',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const submissions = await listSubmissionsForAssignment(id, request.user!.id);
        return reply.send(submissions);
      } catch (err) {
        if (err instanceof AssignmentNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );

  app.post(
    '/api/v0/teacher/submissions/:id/grade',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = createGradeInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

      try {
        const submission = await gradeSubmission(id, request.user!.id, parsed.data);
        return reply.send(submission);
      } catch (err) {
        if (err instanceof SubmissionNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );
}
