import { randomBytes, createPublicKey } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { getDb } from '../../db/client.js';
import { setAuthCookies } from '../../plugins/auth.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const STATE_COOKIE = 'oauth_state';

// Mirrors apps/web/lib/role-home.ts — the frontend page each role lands on.
const ROLE_HOME: Record<'admin' | 'teacher' | 'student', string> = {
  admin: '/admin/users',
  teacher: '/teacher/classes',
  student: '/student',
};

interface GoogleIdTokenPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
}

interface GoogleJwk {
  kid: string;
  [key: string]: unknown;
}

async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdTokenPayload> {
  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded && typeof decoded !== 'string' ? decoded.header.kid : undefined;
  if (!kid) throw new Error('id_token missing kid');

  const certsResponse = await fetch(GOOGLE_CERTS_URL);
  const { keys } = (await certsResponse.json()) as { keys: GoogleJwk[] };
  const jwk = keys.find((k) => k.kid === kid);
  if (!jwk) throw new Error('no matching Google signing key');

  const publicKey = createPublicKey({ key: jwk, format: 'jwk' });

  return jwt.verify(idToken, publicKey, {
    algorithms: ['RS256'],
    audience: process.env.GOOGLE_CLIENT_ID,
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
  }) as unknown as GoogleIdTokenPayload;
}

export default async function oauthRoute(app: FastifyInstance): Promise<void> {
  app.get('/api/v0/auth/google', async (_request, reply) => {
    const state = randomBytes(16).toString('hex');
    reply.setCookie(STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60,
    });

    const url = new URL(GOOGLE_AUTH_URL);
    url.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID || '');
    url.searchParams.set('redirect_uri', process.env.GOOGLE_REDIRECT_URI || '');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);

    return reply.redirect(url.toString());
  });

  app.get('/api/v0/auth/google/callback', async (request, reply) => {
    const query = request.query as { code?: string; state?: string };
    const expectedState = request.cookies[STATE_COOKIE];
    reply.clearCookie(STATE_COOKIE, { path: '/' });

    if (!query.code || !query.state || query.state !== expectedState) {
      return reply.code(401).send({ message: 'Invalid OAuth state' });
    }

    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: query.code,
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: process.env.GOOGLE_REDIRECT_URI || '',
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      return reply.code(401).send({ message: 'Google token exchange failed' });
    }

    const { id_token: idToken } = (await tokenResponse.json()) as { id_token?: string };
    if (!idToken) {
      return reply.code(401).send({ message: 'Google did not return an id_token' });
    }

    let payload: GoogleIdTokenPayload;
    try {
      payload = await verifyGoogleIdToken(idToken);
    } catch {
      return reply.code(401).send({ message: 'Invalid Google id_token' });
    }

    if (!payload.email || !payload.email_verified) {
      return reply.code(401).send({ message: 'Google account email is not verified' });
    }

    // Accounts are Admin-created only (FR-002) — OAuth sign-in links to an
    // existing account by email, it never creates a new one.
    const user = await getDb()
      .selectFrom('users')
      .select(['id', 'role', 'status', 'oauth_provider', 'oauth_subject'])
      .where('email', '=', payload.email)
      .executeTakeFirst();

    if (!user) {
      return reply.code(401).send({ message: 'No account found for this email' });
    }

    if (user.status === 'suspended') {
      return reply.code(401).send({ message: 'Account is suspended' });
    }

    if (user.oauth_provider !== 'google' || user.oauth_subject !== payload.sub) {
      await getDb()
        .updateTable('users')
        .set({ oauth_provider: 'google', oauth_subject: payload.sub })
        .where('id', '=', user.id)
        .execute();
    }

    setAuthCookies(reply, user.id, user.role);

    const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:3000';
    return reply.redirect(`${webOrigin}${ROLE_HOME[user.role]}`);
  });
}
