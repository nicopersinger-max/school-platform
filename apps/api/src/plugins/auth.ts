import type { FastifyInstance, FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import type { User } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from './jwt.js';
import type { UserRole } from '../db/types.js';
import { toPublicUser } from '../lib/user-mapper.js';

export type AuthUser = User;

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';

const baseCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

export function setAuthCookies(reply: FastifyReply, userId: string, role: UserRole): void {
  const accessToken = signAccessToken({ sub: userId, role });
  const refreshToken = signRefreshToken({ sub: userId, role });
  reply.setCookie(ACCESS_COOKIE, accessToken, { ...baseCookieOptions, maxAge: 15 * 60 });
  reply.setCookie(REFRESH_COOKIE, refreshToken, { ...baseCookieOptions, maxAge: 7 * 24 * 60 * 60 });
}

export function clearAuthCookies(reply: FastifyReply): void {
  reply.clearCookie(ACCESS_COOKIE, { path: '/' });
  reply.clearCookie(REFRESH_COOKIE, { path: '/' });
}

async function loadActiveUser(userId: string): Promise<AuthUser | null> {
  const row = await getDb()
    .selectFrom('users')
    .select(['id', 'role', 'name', 'email', 'status', 'teacher_group_id'])
    .where('id', '=', userId)
    .executeTakeFirst();

  return row ? toPublicUser(row) : null;
}

/**
 * Registers cookie support and a global onRequest hook that populates
 * request.user from a fresh DB lookup — never trusting suspension status
 * from the JWT claims — so an Admin suspending an account takes effect on
 * the very next request (FR-004).
 */
export function registerAuth(app: FastifyInstance): void {
  app.register(cookie, { secret: process.env.COOKIE_SECRET });

  app.addHook('onRequest', async (request, reply) => {
    const accessToken = request.cookies[ACCESS_COOKIE];
    let payload = accessToken ? verifyAccessToken(accessToken) : null;

    if (!payload) {
      const refreshToken = request.cookies[REFRESH_COOKIE];
      const refreshPayload = refreshToken ? verifyRefreshToken(refreshToken) : null;
      if (refreshPayload) {
        const user = await loadActiveUser(refreshPayload.sub);
        if (user && user.status === 'active') {
          setAuthCookies(reply, user.id, user.role);
          payload = { sub: user.id, role: user.role };
        }
      }
    }

    if (!payload) return;

    const user = await loadActiveUser(payload.sub);
    if (user && user.status === 'active') {
      request.user = user;
    }
  });
}
