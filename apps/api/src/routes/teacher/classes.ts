import type { FastifyInstance } from 'fastify';
import { addStudentInputSchema, createClassInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import {
  ClassNotFoundError,
  StudentNotFoundError,
  addStudentToClass,
  createClass,
  deleteClass,
  listAllStudents,
  listClassesForTeacher,
  listRosterForClass,
  removeStudentFromClass,
  updateClass,
} from '../../services/class-service.js';

export default async function teacherClassesRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/v0/teacher/classes', { preHandler: requireRole('teacher') }, async (request) => {
    return listClassesForTeacher(request.user!.id);
  });

  app.get('/api/v0/teacher/students', { preHandler: requireRole('teacher') }, async () => {
    return listAllStudents();
  });

  app.post('/api/v0/teacher/classes', { preHandler: requireRole('teacher') }, async (request, reply) => {
    const parsed = createClassInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

    const cls = await createClass(request.user!.id, parsed.data);
    return reply.code(201).send(cls);
  });

  app.patch('/api/v0/teacher/classes/:id', { preHandler: requireRole('teacher') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = createClassInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

    try {
      const cls = await updateClass(id, request.user!.id, parsed.data);
      return reply.send(cls);
    } catch (err) {
      if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
      throw err;
    }
  });

  app.delete('/api/v0/teacher/classes/:id', { preHandler: requireRole('teacher') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      await deleteClass(id, request.user!.id);
      return reply.code(204).send();
    } catch (err) {
      if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
      throw err;
    }
  });

  app.get(
    '/api/v0/teacher/classes/:id/students',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const roster = await listRosterForClass(id, request.user!.id);
        return reply.send(roster);
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );

  app.post(
    '/api/v0/teacher/classes/:id/students',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = addStudentInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

      try {
        await addStudentToClass(id, request.user!.id, parsed.data.studentId);
        return reply.code(201).send({ message: 'Enrolled' });
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        if (err instanceof StudentNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );

  app.delete(
    '/api/v0/teacher/classes/:id/students/:studentId',
    { preHandler: requireRole('teacher') },
    async (request, reply) => {
      const { id, studentId } = request.params as { id: string; studentId: string };
      try {
        await removeStudentFromClass(id, request.user!.id, studentId);
        return reply.code(204).send();
      } catch (err) {
        if (err instanceof ClassNotFoundError) return reply.code(404).send({ message: err.message });
        throw err;
      }
    }
  );
}
