import type { FastifyInstance } from 'fastify';
import { createAssignmentInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import { ClassNotFoundError } from '../../services/class-service.js';
import { createAssignment, listAssignmentsForClass } from '../../services/assignment-service.js';

export default async function teacherAssignmentsRoute(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/v0/teacher/classes/:id/assignments',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const assignments = await listAssignmentsForClass(id, request.user!.id);
        return reply.send(assignments);
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );

  app.post(
    '/api/v0/teacher/classes/:id/assignments',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = createAssignmentInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

      try {
        const assignment = await createAssignment(id, request.user!.id, parsed.data);
        return reply.code(201).send(assignment);
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );
}
