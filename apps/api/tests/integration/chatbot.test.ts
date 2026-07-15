import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { getDb } from '../../src/db/client.js';
import { createUserViaAdmin, loginAsSeedAdmin } from '../helpers/fixtures.js';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';

function anthropicResponse(text: string): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({ content: [{ type: 'text', text }] }),
  } as Response;
}

describe('Chatbot (FR-016, extra credit)', () => {
  let app: FastifyInstance;
  let adminCookies: string[];
  const createdUserIds: string[] = [];
  const originalApiKey = process.env.ANTHROPIC_API_KEY;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
    adminCookies = await loginAsSeedAdmin(app);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalApiKey === undefined) {
      delete process.env.ANTHROPIC_API_KEY;
    } else {
      process.env.ANTHROPIC_API_KEY = originalApiKey;
    }
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await getDb().deleteFrom('users').where('id', 'in', createdUserIds).execute();
    }
    await app.close();
    await getDb().destroy();
  });

  it("answers a basic question grounded in the caller's own data", async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'ChatbotStudent');
    createdUserIds.push(student.id);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(anthropicResponse('You are enrolled in no classes yet.'))
    );

    const res = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: 'What classes am I in?' });

    expect(res.status).toBe(200);
    expect(res.body.answer).toBe('You are enrolled in no classes yet.');
  });

  it('returns 503 when unconfigured, without affecting other routes', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'NoChatbotStudent');
    createdUserIds.push(student.id);

    const res = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: 'What classes am I in?' });
    expect(res.status).toBe(503);

    const classesRes = await request(app.server)
      .get('/api/v0/student/classes')
      .set('Cookie', student.cookies);
    expect(classesRes.status).toBe(200);
  });

  it('builds context for a teacher (own classes/assignments) and an admin (no context)', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const teacher = await createUserViaAdmin(app, adminCookies, 'teacher', 'ChatbotTeacher');
    createdUserIds.push(teacher.id);

    const classRes = await request(app.server)
      .post('/api/v0/teacher/classes')
      .set('Cookie', teacher.cookies)
      .send({ name: 'Chatbot Class' });
    await request(app.server)
      .post(`/api/v0/teacher/classes/${classRes.body.id}/assignments`)
      .set('Cookie', teacher.cookies)
      .send({ title: 'Chatbot Assignment' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(anthropicResponse('You teach Chatbot Class.')));

    const teacherRes = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', teacher.cookies)
      .send({ question: 'What do I teach?' });
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.body.answer).toBe('You teach Chatbot Class.');

    await getDb().deleteFrom('classes').where('id', '=', classRes.body.id).execute();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(anthropicResponse('General answer.')));
    const adminLoginRes = await request(app.server)
      .post('/api/v0/auth/login')
      .send({ email: SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!' });
    const freshAdminCookies = adminLoginRes.headers['set-cookie'] as unknown as string[];

    const adminRes = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', freshAdminCookies)
      .send({ question: 'Anything?' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.answer).toBe('General answer.');
  });

  it('falls back to a default message when the LLM response has no text block', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'NoTextChatbotStudent');
    createdUserIds.push(student.id);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ content: [] }),
      } as Response)
    );

    const res = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: 'What classes am I in?' });
    expect(res.status).toBe(200);
    expect(res.body.answer).toBe("I couldn't come up with an answer to that.");
  });

  it('returns 503 when the LLM provider request fails', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'FailingChatbotStudent');
    createdUserIds.push(student.id);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 } as Response));

    const res = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: 'What classes am I in?' });
    expect(res.status).toBe(503);
  });

  it('rejects unauthenticated callers and invalid input', async () => {
    const noAuth = await request(app.server).post('/api/v0/chatbot/ask').send({ question: 'Hi' });
    expect(noAuth.status).toBe(401);

    process.env.ANTHROPIC_API_KEY = 'test-key';
    const student = await createUserViaAdmin(app, adminCookies, 'student', 'InvalidChatbotStudent');
    createdUserIds.push(student.id);
    const invalid = await request(app.server)
      .post('/api/v0/chatbot/ask')
      .set('Cookie', student.cookies)
      .send({ question: '' });
    expect(invalid.status).toBe(400);
  });
});
