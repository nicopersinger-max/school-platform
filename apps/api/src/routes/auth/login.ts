import type { FastifyInstance } from 'fastify';
import { loginInputSchema } from '@school-portal/shared';
import { getDb } from '../../db/client.js';
import { verifyPassword } from '../../lib/password.js';
import { setAuthCookies } from '../../plugins/auth.js';
import { toPublicUser } from '../../lib/user-mapper.js';

export default async function loginRoute(app: FastifyInstance): Promise<void> {
  app.post('/api/v0/auth/login', async (request, reply) => {
    const parsed = loginInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid email or password format' });
    }

    const { email, password } = parsed.data;

    const user = await getDb()
      .selectFrom('users')
      .select(['id', 'role', 'name', 'email', 'status', 'password_hash', 'teacher_group_id'])
      .where('email', '=', email)
      .executeTakeFirst();

    if (!user || !user.password_hash) {
      return reply.code(401).send({ message: 'Invalid credentials' });
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return reply.code(401).send({ message: 'Invalid credentials' });
    }

    if (user.status === 'suspended') {
      return reply.code(401).send({ message: 'Account is suspended' });
    }

    setAuthCookies(reply, user.id, user.role);

    return reply.send(toPublicUser(user));
  });
}
