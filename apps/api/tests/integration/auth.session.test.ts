import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { signAccessToken } from '../../src/plugins/jwt.js';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

describe('Auth session lifecycle (logout, refresh)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await getDb().destroy();
  });

  it('clears cookies on logout', async () => {
    const loginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD });
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];

    const logoutRes = await request(app.server).post('/api/v0/auth/logout').set('Cookie', cookies);
    expect(logoutRes.status).toBe(200);

    const clearedCookies = (logoutRes.headers['set-cookie'] as unknown as string[]).join(';');
    expect(clearedCookies).toContain('access_token=');
    expect(clearedCookies).toContain('refresh_token=');
  });

  it('transparently refreshes the session from a valid refresh token when the access token is invalid', async () => {
    const loginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD });
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const refreshCookie = cookies.find((c) => c.startsWith('refresh_token='));
    expect(refreshCookie).toBeDefined();

    const res = await request(app.server)
      .get('/api/v0/auth/me')
      .set('Cookie', ['access_token=not-a-valid-token', refreshCookie as string]);

    expect(res.status).toBe(200);
    expect(res.body.email).toBe(SEED_ADMIN_EMAIL);
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('does not authenticate when both the access and refresh tokens are invalid', async () => {
    const res = await request(app.server)
      .get('/api/v0/auth/me')
      .set('Cookie', ['access_token=invalid', 'refresh_token=also-invalid']);
    expect(res.status).toBe(401);
  });

  it('rejects a malformed login body', async () => {
    const res = await request(app.server).post('/api/v0/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  it('rejects a login for an email that does not exist', async () => {
    const res = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: 'nobody-here@example.com', password: 'whatever123' });
    expect(res.status).toBe(401);
  });

  it('rejects a login with the wrong password', async () => {
    const res = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: SEED_ADMIN_EMAIL, password: 'definitely-wrong-password' });
    expect(res.status).toBe(401);
  });

  it('rejects a well-signed access token for a user that no longer exists', async () => {
    const token = signAccessToken({ sub: randomUUID(), role: 'admin' });
    const res = await request(app.server).get('/api/v0/auth/me').set('Cookie', [`access_token=${token}`]);
    expect(res.status).toBe(401);
  });
});
