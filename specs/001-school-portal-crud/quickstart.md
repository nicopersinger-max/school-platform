# Quickstart: School Portal CRUD Application

Validates the feature end-to-end per user story. Endpoint shapes are in
[contracts/openapi.yaml](./contracts/openapi.yaml); entities in
[data-model.md](./data-model.md).

## Prerequisites

- Node.js >= 20, npm >= 10
- Docker & Docker Compose

## Setup

```bash
npm install
docker-compose up -d          # starts Postgres 17 + Redis (see docker-compose.yml)
npm run db:migrate --workspace=apps/api
npm run db:seed --workspace=apps/api   # creates one seeded Admin account
npm run dev                            # starts apps/web (Next.js) + apps/api (Fastify)
```

Seeded Admin credentials and local ports are printed by the seed script.

## US1 — Admin manages accounts and teacher groups

1. Sign in as the seeded Admin.
2. `POST /api/v0/admin/teacher-groups` with a name → 201.
3. `POST /api/v0/admin/users` with `role: teacher` → 201, teacher can now
   sign in.
4. `POST /api/v0/admin/users` with `role: student` → 201, student can now
   sign in.
5. `POST /api/v0/admin/users/{teacherId}/suspend` → 200; confirm the
   teacher can no longer sign in (`/api/v0/auth/login` → 401) or call any
   teacher route (403/401) until `.../unsuspend` is called.

**Expected**: every step reflected immediately in `GET /api/v0/admin/users`
and `GET /api/v0/admin/teacher-groups` — no manual refresh needed (SC-001,
SC-005).

## US2 — Teacher runs classes, assignments, grading

1. Sign in as the teacher created above.
2. `POST /api/v0/teacher/classes` → 201.
3. `POST /api/v0/teacher/classes/{id}/students` with the seeded student's
   id → 201.
4. `POST /api/v0/teacher/classes/{id}/assignments` → 201 (published
   immediately — no draft step, per Clarifications).
5. After the student submits (US3 step 2), `GET
   /api/v0/teacher/assignments/{id}/submissions` → the submission appears.
6. `POST /api/v0/teacher/submissions/{id}/grade` with `{ score: 90,
   feedback: "..." }` → 200.

**Expected**: assignment visible to the enrolled student immediately after
step 4 (SC-002); grade/feedback visible to the student immediately after
step 6 (SC-004).

## US3 — Student completes coursework

1. Sign in as the enrolled student.
2. `GET /api/v0/student/classes` and `GET /api/v0/student/assignments` →
   include the class/assignment from US2.
3. `POST /api/v0/student/assignments/{id}/submissions` with `{ body: "my
   answer" }` → 201.
4. After grading (US2 step 6), `GET /api/v0/student/submissions` → shows
   `score` and `feedback`.

**Expected**: full create-class → enroll → publish → submit → grade loop
completes in well under the 10-minute hands-on budget in SC-007.

## US4 — School Statistics API

1. With the data seeded above, call (any signed-in role):
   - `GET /api/v0/stats/average-grades` → matches the manually computed
     average of all graded submissions.
   - `GET /api/v0/stats/average-grades/{classId}` → matches that class's
     average only.
   - `GET /api/v0/stats/teacher-names`, `/stats/student-names`,
     `/stats/classes`, `/stats/classes/{classId}` → match the seeded data.
2. Call any `/stats/*` endpoint without a session cookie → 401 (FR-015).

**Expected**: figures match manual computation for 100% of sampled classes
(SC-006).

## US5 — Chatbot (extra credit)

1. Sign in as the student from US3.
2. `POST /api/v0/chatbot/ask` with `{ question: "what classes am I in?" }`
   → answer references that student's actual enrolled class(es).
3. Disable/stop the chatbot route and re-run US1-US4 → all still pass
   (chatbot is isolated, per Constitution Principle VI).

## Test suite

```bash
npm run test        # Vitest (unit + integration + component) across workspaces
npm run coverage     # must be 100% per Constitution Principle I
npx playwright test  # E2E across all five user stories
```
