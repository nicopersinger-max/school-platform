'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import type { Assignment, Submission } from '@school-portal/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function StudentAssignmentPage() {
  const { assignmentId } = useParams<{ assignmentId: string }>();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [assignments, submissions] = await Promise.all([
        apiClient.get<Assignment[]>('/api/v0/student/assignments'),
        apiClient.get<Submission[]>('/api/v0/student/submissions'),
      ]);
      const found = assignments.find((a) => a.id === assignmentId) ?? null;
      const existing = submissions.find((s) => s.assignmentId === assignmentId) ?? null;
      setAssignment(found);
      setSubmission(existing);
      setBody(existing?.body ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load assignment');
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post<Submission>(`/api/v0/student/assignments/${assignmentId}/submissions`, { body });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  if (!assignment) {
    return <p className="p-6 text-sm text-muted-foreground">Assignment not found.</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle>{assignment.title}</CardTitle>
        </CardHeader>
        <CardContent>{assignment.instructions && <p className="text-sm">{assignment.instructions}</p>}</CardContent>
      </Card>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {submission?.grade && (
        <Card>
          <CardHeader>
            <CardTitle>Grade: {submission.grade.score}/100</CardTitle>
          </CardHeader>
          {submission.grade.feedback && (
            <CardContent>
              <p className="text-sm">{submission.grade.feedback}</p>
            </CardContent>
          )}
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="submission-body" className="text-sm font-medium">
            Your answer
          </label>
          <textarea
            id="submission-body"
            required
            rows={8}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Submitting…' : submission ? 'Resubmit' : 'Submit'}
        </Button>
      </form>
    </div>
  );
}
