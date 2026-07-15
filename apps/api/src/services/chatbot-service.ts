import type { UserRole } from '../db/types.js';
import { getDb } from '../db/client.js';

export class ChatbotUnavailableError extends Error {}

interface ChatContext {
  classes: { name: string }[];
  assignments: { title: string; className: string }[];
  grades: { assignmentTitle: string; score: number }[];
}

async function buildContext(userId: string, role: UserRole): Promise<ChatContext> {
  if (role === 'student') {
    const classes = await getDb()
      .selectFrom('enrollments')
      .innerJoin('classes', 'classes.id', 'enrollments.class_id')
      .select('classes.name as name')
      .where('enrollments.student_id', '=', userId)
      .execute();

    const assignments = await getDb()
      .selectFrom('enrollments')
      .innerJoin('assignments', 'assignments.class_id', 'enrollments.class_id')
      .innerJoin('classes', 'classes.id', 'assignments.class_id')
      .select(['assignments.title as title', 'classes.name as className'])
      .where('enrollments.student_id', '=', userId)
      .execute();

    const grades = await getDb()
      .selectFrom('submissions')
      .innerJoin('grades', 'grades.submission_id', 'submissions.id')
      .innerJoin('assignments', 'assignments.id', 'submissions.assignment_id')
      .select(['assignments.title as assignmentTitle', 'grades.score as score'])
      .where('submissions.student_id', '=', userId)
      .execute();

    return { classes, assignments, grades };
  }

  if (role === 'teacher') {
    const classes = await getDb()
      .selectFrom('classes')
      .select('name')
      .where('teacher_id', '=', userId)
      .execute();

    const assignments = await getDb()
      .selectFrom('assignments')
      .innerJoin('classes', 'classes.id', 'assignments.class_id')
      .select(['assignments.title as title', 'classes.name as className'])
      .where('classes.teacher_id', '=', userId)
      .execute();

    return { classes, assignments, grades: [] };
  }

  return { classes: [], assignments: [], grades: [] };
}

interface AnthropicContentBlock {
  type: string;
  text?: string;
}

interface AnthropicResponse {
  content?: AnthropicContentBlock[];
}

export async function answerQuestion(
  userId: string,
  role: UserRole,
  question: string
): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new ChatbotUnavailableError('Chatbot is not configured');

  const context = await buildContext(userId, role);
  const systemPrompt =
    "You are a helpful assistant for a school portal. Answer the user's question using ONLY " +
    `the context below about their own data. Be concise.\n\nContext:\n${JSON.stringify(context)}`;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5',
      max_tokens: 300,
      system: systemPrompt,
      messages: [{ role: 'user', content: question }],
    }),
  });

  if (!response.ok) {
    throw new ChatbotUnavailableError('Chatbot request failed');
  }

  const data = (await response.json()) as AnthropicResponse;
  const text = data.content?.find((block) => block.type === 'text')?.text;
  return text ?? "I couldn't come up with an answer to that.";
}
