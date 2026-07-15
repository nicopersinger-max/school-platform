import { generateKeyPairSync, type JsonWebKey } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

const KID = 'test-kid';

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as Response;
}

describe('Google OAuth (research.md decision #3)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdUserIds: string[] = [];
  const originalClientId = process.env.GOOGLE_CLIENT_ID;

  let privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'];
  let publicJwk: JsonWebKey & { kid: string };

  beforeAll(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    app = buildApp();
    await app.ready();
    adminCookies = await loginAsSeedAdmin(app);

    const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    privateKey = keyPair.privateKey;
    publicJwk = { ...(keyPair.publicKey.export({ format: 'jwk' }) as JsonWebKey), kid: KID };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    process.env.GOOGLE_CLIENT_ID = originalClientId;
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await app.close();
    await getDb().destroy();
  });

  function signGoogleIdToken(overrides: Partial<{ email: string; email_verified: boolean; sub: string }>) {
    return jwt.sign(
      {
        sub: overrides.sub ?? 'google-subject-1',
        email: overrides.email,
        email_verified: overrides.email_verified,
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: KID,
        expiresIn: '5m',
        audience: 'test-client-id',
        issuer: 'https://accounts.google.com',
      }
    );
  }

  async function startOAuthFlow() {
    const startRes = await request(app.server).get('/api/v0/auth/google');
    expect(startRes.status).toBe(302);
    expect(startRes.headers.location).toContain('accounts.google.com');
    const stateCookie = (startRes.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('oauth_state=')
    ) as string;
    const state = stateCookie.split('oauth_state=')[1].split(';')[0];
    return { stateCookie, state };
  }

  it('redirects to Google with a state cookie', async () => {
    const { state } = await startOAuthFlow();
    expect(state).toBeTruthy();
  });

  it('rejects a callback with a missing or mismatched state', async () => {
    const { stateCookie } = await startOAuthFlow();

    const missing = await request(app.server).get('/api/v0/auth/google/callback').set('Cookie', stateCookie);
    expect(missing.status).toBe(401);

    const mismatched = await request(app.server)
      .get('/api/v0/auth/google/callback?code=abc&state=wrong-state')
      .set('Cookie', stateCookie);
    expect(mismatched.status).toBe(401);
  });

  it('falls back to empty client_id/redirect_uri when unset', async () => {
    const originalRedirectUri = process.env.GOOGLE_REDIRECT_URI;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_REDIRECT_URI;
    try {
      const res = await request(app.server).get('/api/v0/auth/google');
      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('client_id=');

      const { stateCookie, state } = await startOAuthFlow();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false)));
      const callbackRes = await request(app.server)
        .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
        .set('Cookie', stateCookie);
      expect(callbackRes.status).toBe(401);
    } finally {
      process.env.GOOGLE_CLIENT_ID = 'test-client-id';
      process.env.GOOGLE_REDIRECT_URI = originalRedirectUri;
    }
  });

  it('rejects an id_token that is not a parseable JWT at all', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id_token: 'not-a-jwt-at-all' })));

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects an id_token with no kid header at all', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    const noKidToken = jwt.sign({ sub: 'x' }, privateKey, { algorithm: 'RS256' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id_token: noKidToken })));

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects when the token exchange fails', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false)));

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects when Google does not return an id_token', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects an id_token that fails verification (unknown kid)', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    const badToken = jwt.sign({ sub: 'x' }, privateKey, { algorithm: 'RS256', keyid: 'wrong-kid' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id_token: badToken }))
      .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects an unverified email', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    const idToken = signGoogleIdToken({ email: 'someone@example.com', email_verified: false });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id_token: idToken }))
      .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects a verified email with no matching account', async () => {
    const { stateCookie, state } = await startOAuthFlow();
    const idToken = signGoogleIdToken({ email: 'nobody-oauth@example.com', email_verified: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id_token: idToken }))
      .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('rejects a suspended account', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'OAuthSuspended');
    createdUserIds.push(teacher.id);
    await request(app.server).post(`/api/v0/admin/users/${teacher.id}/suspend`).set('Cookie', adminCookies);

    const { stateCookie, state } = await startOAuthFlow();
    const idToken = signGoogleIdToken({ email: teacher.email, email_verified: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id_token: idToken }))
      .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(401);
  });

  it('links a Google account to an existing user and signs them in', async () => {
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'OAuthLinked');
    createdUserIds.push(teacher.id);

    const { stateCookie, state } = await startOAuthFlow();
    const idToken = signGoogleIdToken({ email: teacher.email, email_verified: true, sub: 'google-sub-linked' });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id_token: idToken }))
      .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${state}`)
      .set('Cookie', stateCookie);
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('/teacher/classes');
    expect(res.headers['set-cookie']).toBeDefined();

    const row = await getDb()
      .selectFrom('users')
      .select(['oauth_provider', 'oauth_subject'])
      .where('id', '=', teacher.id)
      .executeTakeFirstOrThrow();
    expect(row.oauth_provider).toBe('google');
    expect(row.oauth_subject).toBe('google-sub-linked');
  });

  it('signs in a user already linked to the same Google subject without re-updating', async () => {
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'OAuthAlreadyLinked');
    createdUserIds.push(student.id);

    const firstFlow = await startOAuthFlow();
    const idToken = signGoogleIdToken({
      email: student.email,
      email_verified: true,
      sub: 'google-sub-already',
    });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ id_token: idToken }))
        .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }))
    );
    await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${firstFlow.state}`)
      .set('Cookie', firstFlow.stateCookie);
    vi.unstubAllGlobals();

    const secondFlow = await startOAuthFlow();
    const idToken2 = signGoogleIdToken({
      email: student.email,
      email_verified: true,
      sub: 'google-sub-already',
    });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ id_token: idToken2 }))
        .mockResolvedValueOnce(jsonResponse({ keys: [publicJwk] }))
    );
    const res = await request(app.server)
      .get(`/api/v0/auth/google/callback?code=abc&state=${secondFlow.state}`)
      .set('Cookie', secondFlow.stateCookie);
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('/student');
  });
});
