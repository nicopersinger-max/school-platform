'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { Assignment, Class, Submission } from '@school-portal/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function StudentDashboardPage() {
  const [classes, setClasses] = useState<Class[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [classesData, assignmentsData, submissionsData] = await Promise.all([
        apiClient.get<Class[]>('/api/v0/student/classes'),
        apiClient.get<Assignment[]>('/api/v0/student/assignments'),
        apiClient.get<Submission[]>('/api/v0/student/submissions'),
      ]);
      setClasses(classesData);
      setAssignments(assignmentsData);
      setSubmissions(submissionsData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function statusFor(assignmentId: string): string {
    const submission = submissions.find((s) => s.assignmentId === assignmentId);
    if (!submission) return 'Not submitted';
    if (submission.grade) return `Graded: ${submission.grade.score}/100`;
    return 'Submitted, awaiting grade';
  }

  if (loading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section className="space-y-4">
        <h1 className="text-xl font-semibold">My Classes</h1>
        {classes.length === 0 && <p className="text-sm text-muted-foreground">Not enrolled in any classes yet.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {classes.map((cls) => (
            <Card key={cls.id}>
              <CardHeader>
                <CardTitle>{cls.name}</CardTitle>
                {cls.description && <CardDescription>{cls.description}</CardDescription>}
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Assignments</h2>
        {assignments.length === 0 && <p className="text-sm text-muted-foreground">No assignments yet.</p>}
        <ul className="space-y-2">
          {assignments.map((assignment) => (
            <li key={assignment.id} className="flex items-center justify-between rounded-md border p-3">
              <Link
                href={`/student/assignments/${assignment.id}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {assignment.title}
              </Link>
              <span className="text-sm text-muted-foreground">{statusFor(assignment.id)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
