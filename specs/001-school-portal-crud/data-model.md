# Phase 1 Data Model: School Portal CRUD Application

Derived from spec.md Key Entities + Functional Requirements + Clarifications.
Types are illustrative (Kysely/PostgreSQL); exact column types are an
implementation detail for `/speckit-tasks`, not re-litigated here.

## User

Represents an Admin, Teacher, or Student account.

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| role | enum(`admin`, `teacher`, `student`) | immutable after creation (FR-001) |
| name | text | required |
| email | text, unique | login identity; also the join key for OAuth sign-in |
| password_hash | text, nullable | null if the account only ever signs in via OAuth |
| oauth_provider | text, nullable | e.g. `google`; null if never linked |
| oauth_subject | text, nullable | provider's stable user id |
| status | enum(`active`, `suspended`) | Teachers/Students only; Admins are always `active` (FR-004) |
| teacher_group_id | UUID (FK → TeacherGroup), nullable | Teachers only; a teacher belongs to at most one group |
| created_at / updated_at | timestamp | |

**Validation rules**: `email` unique and required; `role` fixed at
creation; `status` meaningful only for `teacher`/`student` roles.

**State transitions**: `active ⇄ suspended`, admin-triggered only
(FR-004). A suspended account is blocked from sign-in and from every
write action; a suspended **teacher's** existing classes/assignments/
grades remain readable by already-enrolled students (Clarifications).

## TeacherGroup

Organizational label only — no functional/permission effect (FR-003,
Clarifications).

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| name | text, unique | |
| created_at / updated_at | timestamp | |

**Validation rules**: cannot be deleted while any `User.teacher_group_id`
still references it — Admin must reassign or unassign its teachers first
(Edge Cases).

## Class

Owned by exactly one Teacher (Assumptions: no co-teaching in this scope).

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| teacher_id | UUID (FK → User, role=teacher) | owner; immutable |
| name | text | required |
| description | text, nullable | |
| created_at / updated_at | timestamp | |

## Enrollment

Join entity: which Students are in which Class (FR-006).

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| class_id | UUID (FK → Class) | |
| student_id | UUID (FK → User, role=student) | |
| created_at | timestamp | |

**Validation rules**: unique on (`class_id`, `student_id`) — a student is
enrolled at most once per class. Removing an enrollment does not delete
that student's existing Submissions/Grades in the class (Assumptions,
Edge Cases) — Submission/Grade rows are retained independent of the
Enrollment row's lifecycle.

## Assignment

Published by a Teacher to a Class; no draft state (Clarifications) — a row
existing **is** it being published.

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| class_id | UUID (FK → Class) | |
| title | text | required |
| instructions | text, nullable | |
| published_at | timestamp | set at creation time (= `created_at`) |
| created_at / updated_at | timestamp | |

## Submission

A Student's text answer to an Assignment (text-only, no file attachments —
Clarifications).

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| assignment_id | UUID (FK → Assignment) | |
| student_id | UUID (FK → User, role=student) | |
| body | text | the student's submitted answer |
| submitted_at | timestamp | updated on resubmission |
| created_at / updated_at | timestamp | |

**Validation rules**: unique on (`assignment_id`, `student_id`) — one
submission row per student per assignment; resubmitting before grading
updates `body`/`submitted_at` in place. A student may only submit to an
assignment in a class they are currently enrolled in (Edge Cases).

**State transitions**: `submitted → graded` (via an attached Grade). Once
graded, Assumptions treat further edits as a re-grade action by the
Teacher rather than the student resubmitting.

## Grade

One-to-one with a Submission (FR-008, Clarifications: percentage scale).

| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| submission_id | UUID (FK → Submission, unique) | one grade per submission |
| score | integer, 0-100 | percentage |
| feedback | text, nullable | written comments |
| graded_by | UUID (FK → User, role=teacher) | |
| graded_at | timestamp | |

**Validation rules**: `score` MUST be an integer in `[0, 100]`; only the
owning Class's Teacher may create/update a Grade for its Submissions
(FR-013).

## Entity Relationship Summary

```text
User (admin) ──manages──> TeacherGroup
User (teacher) ──belongs to (0..1)──> TeacherGroup
User (teacher) ──owns (1..*)──> Class
Class ──has (0..*)──> Enrollment ──references──> User (student)
Class ──has (0..*)──> Assignment
Assignment ──has (0..1 per student)──> Submission ──references──> User (student)
Submission ──has (0..1)──> Grade ──references──> User (teacher, grader)
```
