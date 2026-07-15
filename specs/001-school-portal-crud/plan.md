# Implementation Plan: School Portal CRUD Application

**Branch**: `001-school-portal-crud` | **Date**: 2026-07-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-school-portal-crud/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

A Canvas-style school portal serving three roles (Admin, Teacher, Student)
through role-scoped CRUD: Admins manage user accounts and teacher groups
and suspend/unsuspend accounts; Teachers manage their own classes, rosters,
publish assignments, and grade text submissions with percentage scores and
feedback; Students view their classes/assignments, submit text work, and
view grades/feedback. A protected School Statistics API exposes read-only
aggregates for external analytics. Technical approach: a Next.js 15 (React
19, TailwindCSS, shadcn/Radix) frontend and a Fastify + TypeScript + Zod
backend backed by PostgreSQL 17 via Kysely, with Redis used for read-cache
on the statistics endpoints, JWT-in-httpOnly-cookie auth with one OAuth
provider, delivered as an npm-workspaces monorepo built from a single
root-level Dockerfile.

## Technical Context

**Language/Version**: TypeScript 5.7, Node.js >= 20

**Primary Dependencies**: Next.js 15, React 19, TailwindCSS, Radix UI/shadcn
(frontend); Fastify 5, Zod, @fastify/cookie, @fastify/cors, jsonwebtoken,
ioredis, pg, Kysely (backend)

**Storage**: PostgreSQL 17 via Kysely (typed query builder, migrations via
Kysely's built-in `Migrator`); Redis for statistics-endpoint response
caching only (not used for auth-critical state — see research.md)

**Testing**: Vitest + @testing-library/react (unit/component), Supertest
(API integration), Playwright (E2E); `@vitest/coverage-v8` for 100%
coverage enforcement per Constitution Principle I

**Target Platform**: Linux containers (Docker/Docker Compose), fronted by
Nginx + Certbot in production; modern evergreen browsers for the frontend

**Project Type**: Web application — npm-workspaces monorepo with a
Next.js frontend and a Fastify backend as separate apps

**Performance Goals**: Standard interactive web app — API p95 < 300ms for
CRUD operations, UI route transitions perceived as instant (< 1s), full
page loads < 2s on broadband; these are defaults (not spec-mandated) since
SPECS.md sets no numeric target

**Constraints**: 100% test coverage enforced in CI (Principle I); JWT in
secure httpOnly cookies + 1 OAuth provider, every route authenticated and
role/ownership-checked fresh from the database so a suspension takes
effect on the very next request (Principle II); only `package.json`
dependencies plus optional Radix/shadcn additions (Principle IV); single
root-level Dockerfile + docker-compose (Principle V)

**Scale/Scope**: Hiring-assessment scale — tens of classes, hundreds of
students/submissions; not designed for high-concurrency or horizontal
scale-out

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Test-First & 100% Coverage | Plan allocates unit (services), integration (Supertest routes), component (RTL), and E2E (Playwright) test tasks for every story; CI coverage gate assumed at 100% | PASS |
| II. RBAC & Secure Auth | Every route in contracts/openapi.yaml requires auth; JWT delivered via httpOnly secure cookie; one OAuth provider (Google, see research.md); Stats API included under the same gate | PASS |
| III. Contract-Validated Boundaries | All routes take Zod-validated input/output (see contracts/); all DB access via Kysely; strict TS, no `any` | PASS |
| IV. Locked Dependency Set | No new dependency introduced beyond what's in `package.json`; migrations use Kysely's built-in Migrator (no extra lib); OAuth implemented via plain `fetch` (no OAuth client lib) — see research.md | PASS |
| V. Container-First Deployability | Single root Dockerfile (multi-stage: shared build → api runtime target → web runtime target); existing `docker-compose.yml` covers dev Postgres/Redis; a `docker-compose.prod.yml` builds both app services from the same Dockerfile behind Nginx/Certbot | PASS |
| VI. Simplicity & Scope Discipline | Scope limited to spec's 5 user stories; chatbot (US5) implemented as an isolated route/module that the rest of the app does not depend on | PASS |

No violations — Complexity Tracking table not needed.

## Project Structure

### Documentation (this feature)

```text
specs/001-school-portal-crud/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── openapi.yaml
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
apps/
├── web/                        # Next.js 15 frontend (App Router)
│   ├── app/
│   │   ├── (auth)/             # login, oauth callback pages
│   │   ├── admin/              # user & teacher-group management UI
│   │   ├── teacher/            # class, roster, assignment, grading UI
│   │   ├── student/            # enrolled classes, assignments, grades UI
│   │   └── chatbot/            # extra-credit chatbot widget/route
│   ├── components/             # shadcn/Radix-based shared UI components
│   ├── lib/                    # API client, auth/session helpers
│   └── tests/                  # Vitest + @testing-library/react component tests
│
└── api/                         # Fastify backend
    ├── src/
    │   ├── routes/
    │   │   ├── auth/            # login, oauth, logout, me
    │   │   ├── admin/           # users, teacher-groups, suspend/unsuspend
    │   │   ├── teacher/         # classes, roster, assignments, grading
    │   │   ├── student/         # classes, assignments, submissions, grades
    │   │   ├── stats/           # School Statistics API (v0)
    │   │   └── chatbot/         # extra-credit, isolated module
    │   ├── services/            # role-scoped business logic per resource
    │   ├── db/                  # Kysely instance, generated types, migrations/
    │   ├── schemas/             # Zod request/response schemas (shared shapes)
    │   └── plugins/             # jwt/cookie auth, cors, redis, rbac guard
    └── tests/
        ├── unit/                 # service-level unit tests
        └── integration/          # Supertest route tests

packages/
└── shared/                      # Zod schemas & TS types shared by web + api

e2e/
└── playwright/                  # Cross-app Playwright specs per user story

Dockerfile                       # single root-level, multi-stage (api + web targets)
docker-compose.yml                # existing: postgres + redis (local dev)
docker-compose.prod.yml            # app services (built from Dockerfile) + nginx
```

**Structure Decision**: Web application split into `apps/web` (Next.js
frontend) and `apps/api` (Fastify backend) inside an npm-workspaces
monorepo, with `packages/shared` holding Zod schemas/types used by both so
request/response contracts can't drift between frontend and backend. A
single root-level `Dockerfile` builds both apps as separate stages/targets,
satisfying Constitution Principle V's "singular, root-level Dockerfile"
requirement while still allowing `docker-compose.prod.yml` to run api and
web as distinct services behind Nginx.

## Complexity Tracking

> No Constitution Check violations — this section is intentionally empty.

## Post-Design Constitution Check

*Re-evaluated after Phase 1 (data-model.md, contracts/openapi.yaml,
quickstart.md).*

All six principles remain PASS: the data model introduces no new
dependency or storage technology; every one of the 29 contract paths
requires `cookieAuth` (public only for login/OAuth entry points) and is
role-scoped via `x-roles`; Grade/Submission fields match the Zod-validated
shapes Kysely will persist; the Dockerfile/monorepo structure is unchanged
from the pre-design gate; and the chatbot (`/chatbot/ask`) remains a single
isolated path with no other route or entity depending on it. No new
Complexity Tracking entries required.
