'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { Assignment, User } from '@school-portal/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function TeacherClassDetailPage() {
  const { classId } = useParams<{ classId: string }>();

  const [roster, setRoster] = useState<User[]>([]);
  const [allStudents, setAllStudents] = useState<User[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentInstructions, setAssignmentInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rosterData, studentsData, assignmentsData] = await Promise.all([
        apiClient.get<User[]>(`/api/v0/teacher/classes/${classId}/students`),
        apiClient.get<User[]>('/api/v0/teacher/students'),
        apiClient.get<Assignment[]>(`/api/v0/teacher/classes/${classId}/assignments`),
      ]);
      setRoster(rosterData);
      setAllStudents(studentsData);
      setAssignments(assignmentsData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load class');
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddStudent(event: FormEvent) {
    event.preventDefault();
    if (!selectedStudentId) return;
    setError(null);
    try {
      await apiClient.post(`/api/v0/teacher/classes/${classId}/students`, { studentId: selectedStudentId });
      setSelectedStudentId('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add student');
    }
  }

  async function handleRemoveStudent(studentId: string) {
    setError(null);
    try {
      await apiClient.delete(`/api/v0/teacher/classes/${classId}/students/${studentId}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove student');
    }
  }

  async function handlePublishAssignment(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post(`/api/v0/teacher/classes/${classId}/assignments`, {
        title: assignmentTitle,
        instructions: assignmentInstructions || null,
      });
      setAssignmentTitle('');
      setAssignmentInstructions('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish assignment');
    } finally {
      setSubmitting(false);
    }
  }

  const availableStudents = allStudents.filter((s) => !roster.some((r) => r.id === s.id));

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
        <h2 className="text-lg font-semibold">Roster</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {roster.map((student) => (
              <TableRow key={student.id}>
                <TableCell>{student.name}</TableCell>
                <TableCell>{student.email}</TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => handleRemoveStudent(student.id)}>
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <form onSubmit={handleAddStudent} className="flex items-end gap-2">
          <div className="flex-1 space-y-2">
            <Label htmlFor="add-student">Add student</Label>
            <select
              id="add-student"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={selectedStudentId}
              onChange={(event) => setSelectedStudentId(event.target.value)}
            >
              <option value="">Select a student…</option>
              {availableStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.email})
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={!selectedStudentId}>
            Add
          </Button>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Assignments</h2>
        <ul className="space-y-2">
          {assignments.map((assignment) => (
            <li key={assignment.id}>
              <Link
                href={`/teacher/classes/${classId}/assignments/${assignment.id}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {assignment.title}
              </Link>
            </li>
          ))}
        </ul>
        <form onSubmit={handlePublishAssignment} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="assignment-title">Title</Label>
            <Input
              id="assignment-title"
              required
              value={assignmentTitle}
              onChange={(event) => setAssignmentTitle(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="assignment-instructions">Instructions</Label>
            <Input
              id="assignment-instructions"
              value={assignmentInstructions}
              onChange={(event) => setAssignmentInstructions(event.target.value)}
            />
          </div>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Publishing…' : 'Publish assignment'}
          </Button>
        </form>
      </section>
    </div>
  );
}
