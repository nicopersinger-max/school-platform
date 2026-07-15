import type { FastifyInstance } from 'fastify';
import { chatbotAskInputSchema } from '@school-portal/shared';
import { requireRole } from '../../plugins/rbac.js';
import { ChatbotUnavailableError, answerQuestion } from '../../services/chatbot-service.js';

export default async function chatbotRoute(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/v0/chatbot/ask',
    { preHandler: requireRole('admin', 'teacher', 'student') },
    async (request, reply) => {
      const parsed = chatbotAskInputSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ message: 'Invalid input' });

      try {
        const answer = await answerQuestion(request.user!.id, request.user!.role, parsed.data.question);
        return reply.send({ answer });
      } catch (err) {
        if (err instanceof ChatbotUnavailableError) {
          return reply.code(503).send({ message: err.message });
        }
        throw err;
      }
    }
  );
}
