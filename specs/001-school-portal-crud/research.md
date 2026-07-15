# Phase 0 Research: School Portal CRUD Application

All Technical Context fields were resolvable directly from SPECS.md and
the project constitution — no `NEEDS CLARIFICATION` markers remained after
those were read. The topics below are architecture/implementation
decisions needed before Phase 1 design that the spec/constitution left
open.

## 1. Monorepo layout & workspace tooling

- **Decision**: npm workspaces with `apps/web`, `apps/api`, `packages/shared`.
- **Rationale**: `package.json` already merges frontend (Next/React) and
  backend (Fastify/pg/Kysely) dependencies at the root with no workspace
  split configured yet — SPECS.md's checklist item "Setup monorepo" is
  still open. npm workspaces requires no new dependency (npm >= 10 ships
  it), satisfying Principle IV. A shared package prevents the Zod
  schemas/TS types used for API contracts from drifting between frontend
  and backend.
- **Alternatives considered**: Single Next.js app with API routes
  (rejected — SPECS.md's tech table explicitly separates a Fastify
  backend from the Next.js frontend); pnpm/Turborepo workspaces (rejected
  — would add tooling not in `package.json`, violating Principle IV).

## 2. Single Dockerfile, two runtime processes

- **Decision**: One multi-stage root `Dockerfile` with a shared build stage
  and two final stages/targets (`api`, `web`). `docker-compose.prod.yml`
  builds both services from that one file via `build.target`, run as
  separate containers behind Nginx.
- **Rationale**: Satisfies "containerize all the services so they can be
  spun up via a singular, root-level Dockerfile" literally — one Dockerfile
  is the source for every service image — while keeping api/web as
  independently restartable processes (simpler than shell job-control
  tricks to run two processes in one container, and avoids adding a
  process manager dependency not in `package.json`).
- **Alternatives considered**: One container running both processes via a
  shell script with `&`/`wait` (rejected — fragile process supervision,
  harder log separation, no real benefit over multi-target build).

## 3. Auth: JWT + cookies + OAuth without a client library

- **Decision**: Access token (short-lived, ~15 min) + refresh token
  (~7 days), both JWTs signed with `jsonwebtoken`, delivered as separate
  httpOnly, `Secure`, `SameSite=Lax` cookies via `@fastify/cookie`. OAuth
  provider: **Google**. Implemented with plain `fetch` (Node 20 built-in)
  against Google's standard OAuth 2.0 authorization-code endpoints
  (`/o/oauth2/v2/auth`, `/token`, `/tokeninfo` or ID-token verification) —
  no OAuth client library, since none is in `package.json`.
- **Rationale**: `package.json` has `jsonwebtoken` and `@fastify/cookie`
  but no OAuth SDK (`@fastify/oauth2`, `googleapis`, etc.), and Principle
  IV forbids adding one. Google's OAuth endpoints are plain REST, so a
  hand-rolled authorization-code exchange via `fetch` is a small, well-
  understood amount of code. Google was chosen over Microsoft/GitHub
  because its `tokeninfo`/JWKS-based ID token verification is the simplest
  to implement without an SDK.
- **Suspension enforcement**: every request re-checks the user's
  active/suspended status against PostgreSQL (not just the JWT claims), so
  Admin suspend/unsuspend takes effect on the very next request regardless
  of token expiry — satisfies FR-004/SC-005 without needing a Redis-backed
  token-revocation list.
- **Alternatives considered**: Session-cookie + server-side session store
  in Redis (rejected — spec explicitly says "roll your own JWT with secure
  HTTP-only cookies"); adding `@fastify/oauth2` (rejected — new dependency,
  Principle IV).

## 4. Redis usage

- **Decision**: Redis caches GET responses for the School Statistics API
  only (`average-grades`, `average-grades/:id`, `teacher-names`,
  `student-names`, `classes`, `classes/:id`), short TTL (e.g. 30s),
  invalidated best-effort on grade/class-roster writes.
- **Rationale**: SPECS.md lists Redis as a required layer but doesn't say
  what to cache. The Statistics API is the system's only read-heavy,
  externally-polled surface and can tolerate brief staleness, making it
  the natural cache target. Auth/session state is deliberately kept out of
  Redis (see #3) so suspension enforcement stays immediate and
  DB-consistent rather than depending on cache invalidation correctness.
- **Alternatives considered**: Caching auth/session lookups (rejected —
  would reintroduce the immediate-suspension problem #3 avoids); no Redis
  usage at all (rejected — contradicts the mandated tech stack).

## 5. Database migrations

- **Decision**: Use Kysely's built-in `Migrator` + `FileMigrationProvider`
  (part of the `kysely` package already in `package.json`) with numbered
  migration files under `apps/api/src/db/migrations/`.
- **Rationale**: No separate migration tool is listed in dependencies;
  Kysely ships its own migration runner, so this satisfies Principle IV
  (locked dependency set) while still giving reviewable, ordered schema
  changes per the constitution's Development Workflow gate.
- **Alternatives considered**: `node-pg-migrate`, Prisma Migrate (rejected
  — both are dependencies not present in `package.json`).

## 6. Coverage measurement across the monorepo

- **Decision**: `@vitest/coverage-v8` (already a devDependency) runs per
  workspace (`apps/web`, `apps/api`) with a merged coverage report checked
  against a 100% threshold in CI. Playwright E2E specs are a separate,
  required pass/fail gate — they exercise cross-cutting user-story flows
  but are **not** counted toward the Vitest coverage percentage (standard
  practice: E2E proves behavior, coverage tooling measures unit/
  integration/component code paths).
- **Rationale**: Avoids ambiguity during `/speckit-tasks`/implementation
  about whether "100% coverage" includes Playwright; keeps the coverage
  gate mechanically enforceable by a single tool (`vitest run --coverage`)
  as the constitution's Development Workflow section requires.
- **Alternatives considered**: A single root-level Vitest config spanning
  both apps (rejected — frontend/RTL and backend/Supertest test
  environments differ, e.g. jsdom vs node; per-workspace configs with a
  merged report is the standard Vitest workspaces pattern).
