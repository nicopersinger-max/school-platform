import type { Assignment, Class, CreateSubmissionInput, Submission } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { toPublicClass } from './class-service.js';
import { toPublicAssignment } from './assignment-service.js';

export class NotEnrolledError extends Error {}

export async function listClassesForStudent(studentId: string): Promise<Class[]> {
  const rows = await getDb()
    .selectFrom('enrollments')
    .innerJoin('classes', 'classes.id', 'enrollments.class_id')
    .select([
      'classes.id as id',
      'classes.teacher_id as teacher_id',
      'classes.name as name',
      'classes.description as description',
    ])
    .where('enrollments.student_id', '=', studentId)
    .orderBy('classes.name', 'asc')
    .execute();
  return rows.map(toPublicClass);
}

export async function listAssignmentsForStudent(studentId: string): Promise<Assignment[]> {
  const rows = await getDb()
    .selectFrom('enrollments')
    .innerJoin('assignments', 'assignments.class_id', 'enrollments.class_id')
    .select([
      'assignments.id as id',
      'assignments.class_id as class_id',
      'assignments.title as title',
      'assignments.instructions as instructions',
      'assignments.published_at as published_at',
    ])
    .where('enrollments.student_id', '=', studentId)
    .orderBy('assignments.published_at', 'desc')
    .execute();
  return rows.map(toPublicAssignment);
}

interface SubmissionRow {
  id: string;
  assignment_id: string;
  student_id: string;
  body: string;
  submitted_at: Date;
  score: number | null;
  feedback: string | null;
  graded_at: Date | null;
}

function toPublicSubmission(row: SubmissionRow): Submission {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    body: row.body,
    submittedAt: row.submitted_at.toISOString(),
    grade:
      row.score !== null && row.graded_at !== null
        ? { score: row.score, feedback: row.feedback, gradedAt: row.graded_at.toISOString() }
        : null,
  };
}

function submissionQuery() {
  return getDb()
    .selectFrom('submissions')
    .leftJoin('grades', 'grades.submission_id', 'submissions.id')
    .select([
      'submissions.id as id',
      'submissions.assignment_id as assignment_id',
      'submissions.student_id as student_id',
      'submissions.body as body',
      'submissions.submitted_at as submitted_at',
      'grades.score as score',
      'grades.feedback as feedback',
      'grades.graded_at as graded_at',
    ]);
}

export async function listSubmissionsForStudent(studentId: string): Promise<Submission[]> {
  const rows = await submissionQuery()
    .where('submissions.student_id', '=', studentId)
    .orderBy('submissions.submitted_at', 'desc')
    .execute();
  return rows.map(toPublicSubmission);
}

export async function submitAssignment(
  studentId: string,
  assignmentId: string,
  input: CreateSubmissionInput
): Promise<Submission> {
  const enrolled = await getDb()
    .selectFrom('assignments')
    .innerJoin('enrollments', 'enrollments.class_id', 'assignments.class_id')
    .select('assignments.id as id')
    .where('assignments.id', '=', assignmentId)
    .where('enrollments.student_id', '=', studentId)
    .executeTakeFirst();
  if (!enrolled) throw new NotEnrolledError("Not enrolled in this assignment's class");

  const now = new Date().toISOString();
  await getDb()
    .insertInto('submissions')
    .values({ assignment_id: assignmentId, student_id: studentId, body: input.body })
    .onConflict((oc) =>
      oc.columns(['assignment_id', 'student_id']).doUpdateSet({
        body: input.body,
        submitted_at: now,
        updated_at: now,
      })
    )
    .execute();

  const row = await submissionQuery()
    .where('submissions.assignment_id', '=', assignmentId)
    .where('submissions.student_id', '=', studentId)
    .executeTakeFirstOrThrow();
  return toPublicSubmission(row);
}
