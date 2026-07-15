import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '../db/types.js';

/**
 * Route-level guard enforcing FR-013: every action is restricted to the
 * signed-in user's role. Resource ownership (e.g. "this class belongs to
 * this teacher") is checked separately, inline in each service/route.
 */
export function requireRole(...roles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.user) {
      await reply.code(401).send({ message: 'Not signed in' });
      return;
    }
    if (roles.length > 0 && !roles.includes(request.user.role)) {
      await reply.code(403).send({ message: 'Forbidden' });
    }
  };
}
