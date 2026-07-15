'use client';

import { useState, type FormEvent } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from '@/lib/use-session';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

const CHATBOT_ENABLED = process.env.NEXT_PUBLIC_CHATBOT_ENABLED === 'true';

export function ChatbotWidget() {
  const { user } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  if (!CHATBOT_ENABLED || !user || pathname === '/login') {
    return null;
  }

  async function handleAsk(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setAnswer(null);
    setAsking(true);
    try {
      const res = await apiClient.post<{ answer: string }>('/api/v0/chatbot/ask', { question });
      setAnswer(res.answer);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The chatbot is unavailable right now.');
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open ? (
        <Card className="w-80">
          <CardHeader>
            <CardTitle className="text-sm">Ask a question</CardTitle>
          </CardHeader>
          <form onSubmit={handleAsk}>
            <CardContent className="space-y-3">
              <Input
                aria-label="Question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="What classes am I in?"
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {answer && <p className="text-sm">{answer}</p>}
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Close
              </Button>
              <Button type="submit" size="sm" disabled={asking || !question}>
                {asking ? 'Asking…' : 'Ask'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      ) : (
        <Button onClick={() => setOpen(true)}>Ask a question</Button>
      )}
    </div>
  );
}
