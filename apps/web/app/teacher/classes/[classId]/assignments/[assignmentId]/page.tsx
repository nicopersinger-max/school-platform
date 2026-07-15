'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { Submission, User } from '@school-portal/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface GradeFormState {
  score: string;
  feedback: string;
}

export default function TeacherGradingPage() {
  const { classId, assignmentId } = useParams<{ classId: string; assignmentId: string }>();

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [roster, setRoster] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formState, setFormState] = useState<Record<string, GradeFormState>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [submissionsData, rosterData] = await Promise.all([
        apiClient.get<Submission[]>(`/api/v0/teacher/assignments/${assignmentId}/submissions`),
        apiClient.get<User[]>(`/api/v0/teacher/classes/${classId}/students`),
      ]);
      setSubmissions(submissionsData);
      setRoster(rosterData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load submissions');
    } finally {
      setLoading(false);
    }
  }, [assignmentId, classId]);

  useEffect(() => {
    load();
  }, [load]);

  function studentName(studentId: string): string {
    return roster.find((s) => s.id === studentId)?.name ?? studentId;
  }

  async function handleGrade(submissionId: string) {
    const state = formState[submissionId];
    if (!state) return;
    setError(null);
    setSavingId(submissionId);
    try {
      await apiClient.post(`/api/v0/teacher/submissions/${submissionId}/grade`, {
        score: Number(state.score),
        feedback: state.feedback || null,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save grade');
    } finally {
      setSavingId(null);
    }
  }

  if (loading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <h1 className="text-xl font-semibold">Grade Submissions</h1>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {submissions.length === 0 && <p className="text-sm text-muted-foreground">No submissions yet.</p>}

      <div className="space-y-4">
        {submissions.map((submission) => {
          const state = formState[submission.id] ?? {
            score: submission.grade ? String(submission.grade.score) : '',
            feedback: submission.grade?.feedback ?? '',
          };

          return (
            <Card key={submission.id}>
              <CardHeader>
                <CardTitle>{studentName(submission.studentId)}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="whitespace-pre-wrap text-sm">{submission.body}</p>
                <div className="flex items-end gap-2">
                  <div className="space-y-1">
                    <label htmlFor={`score-${submission.id}`} className="text-sm font-medium">
                      Score (0-100)
                    </label>
                    <Input
                      id={`score-${submission.id}`}
                      type="number"
                      min={0}
                      max={100}
                      className="w-24"
                      value={state.score}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          [submission.id]: { ...state, score: event.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <label htmlFor={`feedback-${submission.id}`} className="text-sm font-medium">
                      Feedback
                    </label>
                    <Input
                      id={`feedback-${submission.id}`}
                      value={state.feedback}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          [submission.id]: { ...state, feedback: event.target.value },
                        }))
                      }
                    />
                  </div>
                  <Button onClick={() => handleGrade(submission.id)} disabled={savingId === submission.id}>
                    {submission.grade ? 'Update grade' : 'Grade'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
