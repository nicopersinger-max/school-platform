import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';

export async function loginAs(app: FastifyInstance, email: string, password: string): Promise<string[]> {
  const res = await request(app.server).post('/api/v0/auth/login').send({ email, password });
  return (res.headers['set-cookie'] as unknown as string[]) ?? [];
}

export async function loginAsSeedAdmin(app: FastifyInstance): Promise<string[]> {
  return loginAs(
    app,
    process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local',
    process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!'
  );
}

export interface CreatedUser {
  id: string;
  email: string;
  password: string;
  cookies: string[];
}

export async function createUserViaAdmin(
  app: FastifyInstance,
  adminCookies: string[],
  role: 'teacher' | 'student',
  namePrefix: string
): Promise<CreatedUser> {
  const email = `${namePrefix.toLowerCase()}-${randomUUID()}@example.com`;
  const password = 'Password123!';
  const res = await request(app.server)
    .post('/api/v0/admin/users')
    .set('Cookie', adminCookies)
    .send({ role, name: `${namePrefix} ${role}`, email, password });
  const cookies = await loginAs(app, email, password);
  return { id: res.body.id, email, password, cookies };
}
