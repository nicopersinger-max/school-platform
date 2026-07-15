import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { registerAuth } from './plugins/auth.js';
import loginRoute from './routes/auth/login.js';
import oauthRoute from './routes/auth/oauth.js';
import sessionRoute from './routes/auth/session.js';
import adminUsersRoute from './routes/admin/users.js';
import adminTeacherGroupsRoute from './routes/admin/teacher-groups.js';
import teacherClassesRoute from './routes/teacher/classes.js';
import teacherAssignmentsRoute from './routes/teacher/assignments.js';
import teacherGradingRoute from './routes/teacher/grading.js';
import studentRoute from './routes/student/index.js';
import statsRoute from './routes/stats/index.js';
import chatbotRoute from './routes/chatbot/index.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  app.register(cors, {
    origin: process.env.WEB_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  registerAuth(app);

  app.get('/api/v0/health', async () => ({ status: 'ok' }));

  app.register(loginRoute);
  app.register(oauthRoute);
  app.register(sessionRoute);
  app.register(adminUsersRoute);
  app.register(adminTeacherGroupsRoute);
  app.register(teacherClassesRoute);
  app.register(teacherAssignmentsRoute);
  app.register(teacherGradingRoute);
  app.register(studentRoute);
  app.register(statsRoute);
  app.register(chatbotRoute);

  return app;
}
