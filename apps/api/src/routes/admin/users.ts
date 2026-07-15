import type { FastifyInstance } from 'fastify';
import { createUserInputSchema, updateUserInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import {
  EmailInUseError,
  UserNotFoundError,
  createUser,
  deleteUser,
  listUsers,
  suspendUser,
  unsuspendUser,
  updateUser,
} from '../../services/admin-user-service.js';

export default async function adminUsersRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/v0/admin/users', { preHandler: requireRole('admin') }, async () => {
    return listUsers();
  });

  app.post('/api/v0/admin/users', { preHandler: requireRole('admin') }, async (request, reply) => {
    const parsed = createUserInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid input' });
    }

    try {
      const user = await createUser(parsed.data);
      return reply.code(201).send(user);
    } catch (err) {
      if (err instanceof EmailInUseError) {
        return reply.code(409).send({ message: err.message });
      }
      throw err;
    }
  });

  app.patch('/api/v0/admin/users/:id', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = updateUserInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid input' });
    }

    try {
      const user = await updateUser(id, parsed.data);
      return reply.send(user);
    } catch (err) {
      if (err instanceof UserNotFoundError) return reply.code(404).send({ message: err.message });
      if (err instanceof EmailInUseError) return reply.code(409).send({ message: err.message });
      throw err;
    }
  });

  app.delete('/api/v0/admin/users/:id', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      await deleteUser(id);
      return reply.code(204).send();
    } catch (err) {
      if (err instanceof UserNotFoundError) return reply.code(404).send({ message: err.message });
      throw err;
    }
  });

  app.post('/api/v0/admin/users/:id/suspend', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const user = await suspendUser(id);
      return reply.send(user);
    } catch (err) {
      if (err instanceof UserNotFoundError) return reply.code(404).send({ message: err.message });
      throw err;
    }
  });

  app.post('/api/v0/admin/users/:id/unsuspend', { preHandler: requireRole('admin') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const user = await unsuspendUser(id);
      return reply.send(user);
    } catch (err) {
      if (err instanceof UserNotFoundError) return reply.code(404).send({ message: err.message });
      throw err;
    }
  });
}
