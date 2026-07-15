import type { FastifyInstance } from 'fastify';
import { createTeacherGroupInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import {
  TeacherGroupNameInUseError,
  TeacherGroupNotEmptyError,
  TeacherGroupNotFoundError,
  createTeacherGroup,
  deleteTeacherGroup,
  listTeacherGroups,
  renameTeacherGroup,
} from '../../services/teacher-group-service.js';

export default async function adminTeacherGroupsRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/v0/admin/teacher-groups', { preHandler: requireRole('admin') }, async () => {
    return listTeacherGroups();
  });

  app.post('/api/v0/admin/teacher-groups', { preHandler: requireRole('admin') }, async (request, reply) => {
    const parsed = createTeacherGroupInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid input' });
    }

    try {
      const group = await createTeacherGroup(parsed.data);
      return reply.code(201).send(group);
    } catch (err) {
      if (err instanceof TeacherGroupNameInUseError) {
        return reply.code(409).send({ message: err.message });
      }
      throw err;
    }
  });

  app.patch('/api/v0/admin/teacher-groups/:id', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = createTeacherGroupInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid input' });
    }

    try {
      const group = await renameTeacherGroup(id, parsed.data.name);
      return reply.send(group);
    } catch (err) {
      if (err instanceof TeacherGroupNotFoundError) return reply.code(404).send({ message: err.message });
      if (err instanceof TeacherGroupNameInUseError) return reply.code(409).send({ message: err.message });
      throw err;
    }
  });

  app.delete('/api/v0/admin/teacher-groups/:id', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      await deleteTeacherGroup(id);
      return reply.code(204).send();
    } catch (err) {
      if (err instanceof TeacherGroupNotFoundError) return reply.code(404).send({ message: err.message });
      if (err instanceof TeacherGroupNotEmptyError) return reply.code(409).send({ message: err.message });
      throw err;
    }
  });
}
