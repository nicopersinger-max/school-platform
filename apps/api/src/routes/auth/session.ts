import type { FastifyInstance } from 'fastify';
import { clearAuthCookies } from '../../plugins/auth.js';

export default async function sessionRoute(app: FastifyInstance): Promise<void> {
  app.post('/api/v0/auth/logout', async (_request, reply) => {
    clearAuthCookies(reply);
    return reply.send({ message: 'Signed out' });
  });

  app.get('/api/v0/auth/me', async (request, reply) => {
    if (!request.user) {
      return reply.code(401).send({ message: 'Not signed in' });
    }
    return reply.send(request.user);
  });
}
