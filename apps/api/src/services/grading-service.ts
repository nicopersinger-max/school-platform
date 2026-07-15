import type { CreateGradeInput, Submission } from '@school-portal/shared';
import { getDb } from '../db/client.js';
import { AssignmentNotFoundError } from './assignment-service.js';

export class SubmissionNotFoundError extends Error {}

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

export async function listSubmissionsForAssignment(
  assignmentId: string,
  teacherId: string
): Promise<Submission[]> {
  const owned = await getDb()
    .selectFrom('assignments')
    .innerJoin('classes', 'classes.id', 'assignments.class_id')
    .select('assignments.id as id')
    .where('assignments.id', '=', assignmentId)
    .where('classes.teacher_id', '=', teacherId)
    .executeTakeFirst();
  if (!owned) throw new AssignmentNotFoundError('Assignment not found');

  const rows = await submissionQuery()
    .where('submissions.assignment_id', '=', assignmentId)
    .orderBy('submissions.submitted_at', 'asc')
    .execute();
  return rows.map(toPublicSubmission);
}

export async function gradeSubmission(
  submissionId: string,
  teacherId: string,
  input: CreateGradeInput
): Promise<Submission> {
  const owned = await getDb()
    .selectFrom('submissions')
    .innerJoin('assignments', 'assignments.id', 'submissions.assignment_id')
    .innerJoin('classes', 'classes.id', 'assignments.class_id')
    .select('submissions.id as id')
    .where('submissions.id', '=', submissionId)
    .where('classes.teacher_id', '=', teacherId)
    .executeTakeFirst();
  if (!owned) throw new SubmissionNotFoundError('Submission not found');

  await getDb()
    .insertInto('grades')
    .values({
      submission_id: submissionId,
      score: input.score,
      feedback: input.feedback ?? null,
      graded_by: teacherId,
      graded_at: new Date().toISOString(),
    })
    .onConflict((oc) =>
      oc.column('submission_id').doUpdateSet({
        score: input.score,
        feedback: input.feedback ?? null,
        graded_by: teacherId,
        graded_at: new Date().toISOString(),
      })
    )
    .execute();

  const row = await submissionQuery().where('submissions.id', '=', submissionId).executeTakeFirstOrThrow();
  return toPublicSubmission(row);
}
