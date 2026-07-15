---

description: "Task list for School Portal CRUD Application"
---

# Tasks: School Portal CRUD Application

**Input**: Design documents from `/specs/001-school-portal-crud/`
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: Tests are **NON-NEGOTIABLE** for this project (Constitution Principle I: Test-First & 100% Coverage; SPECS.md testing section). Every story phase below includes test tasks that MUST be written and MUST fail before their implementation tasks.

**Organization**: Tasks are grouped by user story (from spec.md) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1-US5)
- Paths are absolute from repository root, matching plan.md's Project Structure

## Path Conventions

- Frontend: `apps/web/` (Next.js 15 App Router)
- Backend: `apps/api/` (Fastify)
- Shared: `packages/shared/` (Zod schemas/types)
- E2E: `e2e/playwright/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Turn the current flat `package.json` into the npm-workspaces monorepo the plan calls for, with no new dependencies (Constitution Principle IV).

- [X] T001 Add `"workspaces": ["apps/*", "packages/*"]` to root `package.json`; create `apps/web/package.json`, `apps/api/package.json`, `packages/shared/package.json`, moving Next/React/Tailwind/Radix deps into `apps/web`, Fastify/Zod/Kysely/pg/ioredis/jsonwebtoken/@fastify/cookie/@fastify/cors into `apps/api`, and keeping lint/test/build tooling as root devDependencies
- [X] T002 [P] Create `tsconfig.base.json` at repo root (strict mode, no implicit `any`) and `apps/web/tsconfig.json`, `apps/api/tsconfig.json`, `packages/shared/tsconfig.json` extending it
- [X] T003 [P] Initialize `apps/web` as a Next.js 15 App Router project: `apps/web/next.config.js`, `apps/web/app/layout.tsx`, `apps/web/app/globals.css` wired to the existing Tailwind/PostCSS/autoprefixer config
- [X] T004 [P] Initialize `apps/api` as a Fastify project: `apps/api/src/app.ts` (Fastify instance + `@fastify/cors`), `apps/api/src/server.ts` (listen, reads `PORT` from env)
- [X] T005 [P] Scaffold `packages/shared/src/index.ts` for cross-app Zod schemas/types, consumed by `apps/web` and `apps/api` via the workspace protocol
- [X] T006 [P] Configure Vitest workspaces: `apps/web/vitest.config.ts` (jsdom, `@testing-library/react` + `jest-dom` setup), `apps/api/vitest.config.ts` (node env), root `vitest.workspace.ts`, with `@vitest/coverage-v8` thresholds set to 100% in each
- [X] T007 [P] Configure Playwright in `e2e/playwright/playwright.config.ts` against the local dev servers (`WEB_PORT`/`PORT` from `.env.example`)
- [X] T008 Update root `package.json` scripts (`dev`, `build`, `test`, `coverage`, `lint`) to run across both workspaces using npm's built-in `--workspace`/`-ws` flags (no new process-manager dependency)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema, auth, and app shells every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T009 Configure the Kysely + `pg` connection in `apps/api/src/db/client.ts`, reading `DATABASE_URL` from env
- [X] T010 Write the initial migration `apps/api/src/db/migrations/0001_init.ts` creating `users`, `teacher_groups`, `classes`, `enrollments`, `assignments`, `submissions`, `grades` per [data-model.md](./data-model.md) (enums for `role`/`status`, FKs, unique constraints on email / (class_id, student_id) / (assignment_id, student_id) / submission_id)
- [X] T011 [P] Set up Kysely's `FileMigrationProvider` + a `apps/api/src/db/migrate.ts` runner, exposed as the `db:migrate` npm script
- [X] T012 [P] Write `apps/api/src/db/seed.ts` creating one seeded Admin account, exposed as the `db:seed` npm script (per [quickstart.md](./quickstart.md))
- [X] T013 [P] Configure the Redis client in `apps/api/src/plugins/redis.ts` (`ioredis`), reading `REDIS_URL`, for stats-cache use only (research.md decision #4)
- [X] T014 [P] Implement JWT issue/verify helpers in `apps/api/src/plugins/jwt.ts` — short-lived access token (~15 min) + refresh token (~7 days), signed with `jsonwebtoken` (research.md decision #3)
- [X] T015 Implement the cookie-auth Fastify plugin `apps/api/src/plugins/auth.ts`: sets httpOnly/Secure/SameSite=Lax cookies via `@fastify/cookie`, verifies the JWT on every request, and re-loads the user's role/status fresh from PostgreSQL so a suspension takes effect on the very next request (FR-004, depends on T014)
- [X] T016 Implement the RBAC guard `apps/api/src/plugins/rbac.ts` (`requireRole(...roles)`), enforcing FR-013 role/ownership checks, used by every non-public route (depends on T015)
- [X] T017 [P] Define shared Zod schemas for User/TeacherGroup/Class/Enrollment/Assignment/Submission/Grade in `packages/shared/src/schemas.ts` matching data-model.md's field constraints (e.g. `score`: integer 0-100)
- [X] T018 [P] Implement `POST /api/v0/auth/login` in `apps/api/src/routes/auth/login.ts` (email + password against `password_hash`)
- [X] T019 [P] Implement `GET /api/v0/auth/google` + `GET /api/v0/auth/google/callback` in `apps/api/src/routes/auth/oauth.ts` — hand-rolled `fetch`-based Google authorization-code exchange (research.md decision #3); the callback looks up the existing user by the verified email and links `oauth_provider`/`oauth_subject` (accounts are Admin-created only per FR-002 — OAuth sign-in never creates a new account)
- [X] T020 [P] Implement `POST /api/v0/auth/logout` + `GET /api/v0/auth/me` in `apps/api/src/routes/auth/session.ts`
- [X] T021 Register all auth routes and plugins (T013-T020) in `apps/api/src/app.ts`
- [X] T022 [P] Build the shared API client `apps/web/lib/api-client.ts` (fetch wrapper with `credentials: 'include'`) and `apps/web/lib/use-session.ts` session hook
- [X] T023 [P] Build the login page `apps/web/app/(auth)/login/page.tsx` (email/password form + "Sign in with Google" link) using shadcn Button/Input/Card (install these shadcn/Radix primitives per Constitution Principle IV)
- [X] T024 [P] Build the root layout/nav shell `apps/web/app/layout.tsx` + `apps/web/components/nav.tsx`, branching by signed-in role

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Admin manages accounts and teacher groups (Priority: P1) 🎯 MVP

**Goal**: Admin can create/update/delete teacher and student accounts, manage teacher groups, and suspend/unsuspend accounts.

**Independent Test**: Admin creates a teacher, a student, and a teacher group, then suspends and unsuspends each account — verified entirely through Admin-facing routes/UI, no class or assignment required.

### Tests for User Story 1

- [X] T025 [P] [US1] Integration test (Supertest) for admin user CRUD + suspend/unsuspend in `apps/api/tests/integration/admin.users.test.ts` (FR-002, FR-004)
- [X] T026 [P] [US1] Integration test for teacher-group CRUD, including delete-while-nonempty conflict, in `apps/api/tests/integration/admin.teacher-groups.test.ts` (FR-003, Edge Cases)
- [X] T027 [P] [US1] Component test for the Admin users table + suspend/unsuspend toggle in `apps/web/tests/admin/users-table.test.tsx`
- [X] T028 [P] [US1] Component test for Admin teacher-group management in `apps/web/tests/admin/teacher-groups.test.tsx`
- [X] T029 [P] [US1] Playwright E2E spec `e2e/playwright/admin-manages-accounts.spec.ts` covering Acceptance Scenarios 1-4

### Implementation for User Story 1

- [X] T030 [P] [US1] Implement `AdminUserService` in `apps/api/src/services/admin-user-service.ts` (create/list/update/delete/suspend/unsuspend, password hashing)
- [X] T031 [P] [US1] Implement `TeacherGroupService` in `apps/api/src/services/teacher-group-service.ts` (CRUD + empty-check on delete)
- [X] T032 [US1] Implement admin user routes in `apps/api/src/routes/admin/users.ts` per contracts/openapi.yaml, gated by `requireRole('admin')` (depends on T030, T016)
- [X] T033 [US1] Implement admin teacher-group routes in `apps/api/src/routes/admin/teacher-groups.ts` (depends on T031, T016)
- [X] T034 [US1] Register admin routes in `apps/api/src/app.ts` (depends on T032, T033)
- [X] T035 [P] [US1] Build the Admin users page `apps/web/app/admin/users/page.tsx` (table + create form + suspend/unsuspend actions) using shadcn Table/Dialog/Select
- [X] T036 [P] [US1] Build the Admin teacher-groups page `apps/web/app/admin/teacher-groups/page.tsx` (list + create/rename/delete)
- [X] T037 [US1] Wire Admin nav links into `apps/web/components/nav.tsx`

**Checkpoint**: User Story 1 is fully functional and independently testable.

---

## Phase 4: User Story 2 - Teacher runs classes, assignments, and grading (Priority: P2)

**Goal**: Teacher creates/manages classes, controls the roster, publishes assignments, and grades submissions with a percentage + feedback.

**Independent Test**: Teacher creates a class, adds a (seeded) student, publishes an assignment, and grades a (seeded) submission — verified via Teacher-facing routes/UI.

### Tests for User Story 2

- [X] T038 [P] [US2] Integration test for class CRUD + roster add/remove in `apps/api/tests/integration/teacher.classes.test.ts` (FR-005, FR-006)
- [X] T039 [P] [US2] Integration test for assignment publish (immediate, no draft) in `apps/api/tests/integration/teacher.assignments.test.ts` (FR-007)
- [X] T040 [P] [US2] Integration test for grading a submission, including the 0-100 score boundary, in `apps/api/tests/integration/teacher.grading.test.ts` (FR-008)
- [X] T041 [P] [US2] Component test for the Teacher class/roster UI in `apps/web/tests/teacher/classes.test.tsx`
- [X] T042 [P] [US2] Component test for the Teacher grading UI in `apps/web/tests/teacher/grading.test.tsx`
- [X] T043 [P] [US2] Playwright E2E spec `e2e/playwright/teacher-runs-class.spec.ts` covering Acceptance Scenarios 1-4

### Implementation for User Story 2

- [X] T044 [P] [US2] Implement `ClassService` in `apps/api/src/services/class-service.ts` (CRUD with ownership checks, add/remove roster)
- [X] T045 [P] [US2] Implement `AssignmentService` in `apps/api/src/services/assignment-service.ts` (create = publish immediately)
- [X] T046 [P] [US2] Implement `GradingService` in `apps/api/src/services/grading-service.ts` (attach score + feedback to a submission; ownership check via class → assignment → submission chain)
- [X] T047 [US2] Implement teacher class/roster routes in `apps/api/src/routes/teacher/classes.ts` (depends on T044, T016)
- [X] T048 [US2] Implement teacher assignment routes in `apps/api/src/routes/teacher/assignments.ts` (depends on T045, T016)
- [X] T049 [US2] Implement teacher submission/grading routes in `apps/api/src/routes/teacher/grading.ts` (depends on T046, T016)
- [X] T050 [US2] Register teacher routes in `apps/api/src/app.ts` (depends on T047-T049)
- [X] T051 [P] [US2] Build Teacher classes list/detail pages `apps/web/app/teacher/classes/page.tsx` + `apps/web/app/teacher/classes/[classId]/page.tsx` (roster management, publish-assignment form)
- [X] T052 [P] [US2] Build the Teacher grading page `apps/web/app/teacher/classes/[classId]/assignments/[assignmentId]/page.tsx` (submissions list + grade/feedback form)
- [X] T053 [US2] Wire Teacher nav links into `apps/web/components/nav.tsx`

**Checkpoint**: User Stories 1 AND 2 both work independently.

---

## Phase 5: User Story 3 - Student completes coursework (Priority: P3)

**Goal**: Student views enrolled classes/assignments, submits text work, and views grades/feedback.

**Independent Test**: A (seeded) enrolled Student submits a published assignment and later sees the grade/feedback the Teacher left — verified via Student-facing routes/UI.

### Tests for User Story 3

- [X] T054 [P] [US3] Integration test for the student classes/assignments view in `apps/api/tests/integration/student.view.test.ts` (FR-009)
- [X] T055 [P] [US3] Integration test for submission create/resubmit, plus the not-enrolled rejection edge case, in `apps/api/tests/integration/student.submissions.test.ts` (FR-010, Edge Cases)
- [X] T056 [P] [US3] Integration test for viewing own grades/feedback in `apps/api/tests/integration/student.grades.test.ts` (FR-011)
- [X] T057 [P] [US3] Component test for the Student dashboard (classes/assignments) in `apps/web/tests/student/dashboard.test.tsx`
- [X] T058 [P] [US3] Component test for the Student submission form + grade/feedback display in `apps/web/tests/student/submission.test.tsx`
- [X] T059 [P] [US3] Playwright E2E spec `e2e/playwright/student-completes-coursework.spec.ts` covering Acceptance Scenarios 1-3

### Implementation for User Story 3

- [X] T060 [P] [US3] Implement `StudentService` in `apps/api/src/services/student-service.ts` (list own classes/assignments/submissions, enrollment-ownership checks)
- [X] T061 [US3] Implement student routes in `apps/api/src/routes/student/index.ts` (depends on T060, T016)
- [X] T062 [US3] Register student routes in `apps/api/src/app.ts` (depends on T061)
- [X] T063 [P] [US3] Build the Student dashboard page `apps/web/app/student/page.tsx` (enrolled classes + assignments)
- [X] T064 [P] [US3] Build the Student assignment detail/submission page `apps/web/app/student/assignments/[assignmentId]/page.tsx` (submit textarea; shows grade/feedback once graded)
- [X] T065 [US3] Wire Student nav links into `apps/web/components/nav.tsx`

**Checkpoint**: User Stories 1, 2, AND 3 work independently — the core teach/learn loop is complete.

---

## Phase 6: User Story 4 - External analytics via School Statistics API (Priority: P4)

**Goal**: Authenticated external callers can retrieve average grades, teacher/student name lists, class lists, and class rosters.

**Independent Test**: Seed classes/students/graded submissions, call each `/api/v0/stats/*` endpoint, and confirm the figures match the underlying data — independent of any UI.

### Tests for User Story 4

- [X] T066 [P] [US4] Integration test for all 6 stats endpoints (overall + per-class average, teacher-names, student-names, classes, class roster), including the unauthenticated-401 case, in `apps/api/tests/integration/stats.test.ts` (FR-014, FR-015)
- [X] T067 [P] [US4] Unit test for average-grade computation's empty-class case in `apps/api/tests/unit/stats-service.test.ts` (Edge Cases)

### Implementation for User Story 4

- [X] T068 [P] [US4] Implement `StatsService` in `apps/api/src/services/stats-service.ts` (average-grade aggregate queries via Kysely, list queries)
- [X] T069 [US4] Implement Redis-cached stats routes in `apps/api/src/routes/stats/index.ts` per contracts/openapi.yaml (short-TTL cache-aside, research.md decision #4; depends on T068, T013, T016)
- [X] T070 [US4] Register stats routes in `apps/api/src/app.ts` (depends on T069)

**Checkpoint**: User Stories 1-4 functional; external analytics available.

---

## Phase 7: User Story 5 - Chatbot answers basic questions (Priority: P5) — Extra Credit

**Goal**: Signed-in user asks the chatbot a basic question and gets an answer grounded in their own data, without affecting the rest of the app if disabled.

**Independent Test**: Ask the chatbot a basic question as a seeded user and confirm the answer reflects that user's real data; confirm Stories 1-4 still pass with the chatbot disabled.

### Tests for User Story 5

- [X] T071 [P] [US5] Integration test for `POST /api/v0/chatbot/ask`, scoped to the caller's own data, in `apps/api/tests/integration/chatbot.test.ts`
- [X] T072 [P] [US5] Playwright E2E spec `e2e/playwright/chatbot.spec.ts` covering Acceptance Scenarios 1-2

### Implementation for User Story 5

- [X] T073 [US5] Implement `ChatbotService` in `apps/api/src/services/chatbot-service.ts` (calls the LLM provider with the caller's own classes/assignments/grades as context)
- [X] T074 [US5] Implement the isolated chatbot route in `apps/api/src/routes/chatbot/index.ts`, registered independently in `apps/api/src/app.ts` behind an env-var feature flag so its absence never breaks Stories 1-4 (Constitution Principle VI; depends on T073)
- [X] T075 [P] [US5] Build the chatbot widget `apps/web/app/chatbot/chatbot-widget.tsx`, mounted app-wide, rendering nothing if the feature flag is off

**Checkpoint**: All 5 user stories functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T076 [P] Write the single root-level multi-stage `Dockerfile` (deps → build → `api` runtime target → `web` runtime target) per plan.md's Project Structure
- [X] T077 [P] Write `docker-compose.prod.yml` running `api` + `web` (built from Dockerfile targets) behind Nginx, with a Certbot-issued cert per the Deployment Guide (Constitution Principle V)
- [X] T078 [P] Add `.github/workflows/ci.yml`: install, lint, typecheck, `npm run test`, enforce 100% coverage, `docker build` both targets, push images to Docker Hub on `main` (Constitution Development Workflow, SPECS.md CI/CD section)
- [X] T079 [P] Run `npm run coverage` and close any remaining gaps to hit 100% across `apps/web` and `apps/api`
- [X] T080 Run the full [quickstart.md](./quickstart.md) validation end-to-end across all 5 user stories and fix any discrepancies found
- [X] T081 [P] Update root `README.md` with the actual monorepo setup/run/test instructions, replacing the hiring-template placeholder content

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Stories (Phase 3-7)**: All depend on Foundational; independent of each other's implementation, though P1→P2→P3 is the natural build order since P2's independent test is easiest to verify once P1 exists, and P3's independent test is easiest once P2 exists (each *can* be built and tested with seeded data alone, per each story's Independent Test)
- **Polish (Phase 8)**: Depends on all desired user stories being complete

### User Story Dependencies

- **US1 (P1)**: No dependency on other stories
- **US2 (P2)**: No hard dependency on US1's code, but needs at least one seeded Teacher/Student to test against
- **US3 (P3)**: No hard dependency on US2's code, but needs a seeded Class + Assignment to test against
- **US4 (P4)**: Reads data US1-US3 create; independently testable via seed data alone
- **US5 (P5)**: Fully independent; must not gate or break US1-US4

### Within Each User Story

- Tests MUST be written and MUST fail before implementation (Constitution Principle I)
- Services before routes; routes before route registration; backend before/parallel with frontend pages
- Story complete before moving to the next priority (recommended order, not a hard gate)

### Parallel Opportunities

- All Setup tasks marked [P] run in parallel once T001 lands
- Foundational tasks marked [P] run in parallel (e.g., T011-T014, T017-T020, T022-T024)
- Once Foundational completes, all 5 user stories can be staffed in parallel
- All test tasks marked [P] within a story run in parallel
- All service/page tasks marked [P] within a story run in parallel

---

## Parallel Example: User Story 1

```bash
# Tests together:
Task: "Integration test for admin user CRUD + suspend/unsuspend in apps/api/tests/integration/admin.users.test.ts"
Task: "Integration test for teacher-group CRUD in apps/api/tests/integration/admin.teacher-groups.test.ts"
Task: "Component test for Admin users table in apps/web/tests/admin/users-table.test.tsx"
Task: "Component test for Admin teacher-groups UI in apps/web/tests/admin/teacher-groups.test.tsx"

# Services together:
Task: "Implement AdminUserService in apps/api/src/services/admin-user-service.ts"
Task: "Implement TeacherGroupService in apps/api/src/services/teacher-group-service.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (blocks everything)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: run T025-T029 and confirm they pass against real routes/UI
5. Demo: an Admin creating/suspending accounts and managing teacher groups

### Incremental Delivery

1. Setup + Foundational → foundation ready
2. Add US1 → validate independently → demo (MVP)
3. Add US2 → validate independently → demo
4. Add US3 → validate independently → demo (core loop complete)
5. Add US4 → validate independently → demo (external analytics)
6. Add US5 → validate independently → demo (extra credit)
7. Phase 8: Polish, Docker/CI, coverage close-out, quickstart validation

---

## Notes

- [P] tasks = different files, no dependency on an incomplete task
- [Story] label maps each task to its user story for traceability
- Tests MUST fail before their corresponding implementation task is started
- Commit after each task or logical group
- Every route task must match its shape in [contracts/openapi.yaml](./contracts/openapi.yaml) and its entity in [data-model.md](./data-model.md)
