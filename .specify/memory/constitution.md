<!--
Sync Impact Report
Version change: 1.0.0 → 1.1.0
Modified principles:
  - II. Role-Based Access Control & Secure Auth → amended: auth/role checks MUST
    be implemented as a Higher-Order Function (HOF) wrapping the route handler,
    not inline checks in the handler body.
  - V. Container-First Deployability → renamed "Production-Only
    Containerization; Raw Node for Local Dev" and narrowed: docker-compose is
    for PRODUCTION only; local development MUST run in a raw Node.js
    environment (no Docker required to develop locally).
Added sections:
  - Core Principle VII. Recipe Pattern for Orchestration Code (NON-NEGOTIABLE)
    — API route handlers and Next.js page.tsx files must read as a linear
    recipe of named steps, with real logic in helper functions; page.tsx
    files decompose into components colocated in a components/ folder at the
    same directory level as the page.
  - Development Workflow bullet: mandatory root-level .env.example file kept
    in sync with actual env var usage.
Removed sections: none
Templates requiring updates:
  - .specify/templates/plan-template.md ✅ no change needed (Constitution
    Check table is generated fresh per plan from this file; no hardcoded
    principle text in the template itself)
  - .specify/templates/spec-template.md ✅ no change needed
  - .specify/templates/tasks-template.md ✅ no change needed
  - .specify/templates/checklist-template.md ✅ no change needed
Follow-up TODOs:
  - specs/001-school-portal-crud/plan.md's Constitution Check table (rows II
    and V) was written against the prior wording (inline auth references and
    "existing docker-compose.yml covers dev Postgres/Redis") and now needs a
    manual re-check against v1.1.0 before that plan proceeds further.
-->

# Concentrate.ai School Portal Platform Constitution

## Core Principles

### I. Test-First & 100% Coverage (NON-NEGOTIABLE)

Every service method, API endpoint, and key UI component MUST have
corresponding tests before a change is considered done: unit tests for
service logic, integration tests (Supertest) for API endpoints, component
tests (Vitest + @testing-library/react) for UI, and Playwright E2E tests for
full app flows. CI/CD MUST fail the build if coverage drops below 100%. A
feature is not "complete" merely because it runs manually — it is complete
when its tests exist, pass, and cover it.

**Rationale**: SPECS.md mandates 100% enforced coverage as a hard CI gate;
partial coverage on a hiring-assessment-grade CRUD system signals untested
edge cases in grading, submission, and access-control logic where bugs are
costly and hard to detect visually.

### II. Role-Based Access Control & Secure Auth (NON-NEGOTIABLE)

Every API route MUST authenticate the caller and authorize the action
against the caller's role (Admin, Teacher, Student) before touching data —
no endpoint is reachable by default; access is explicitly granted per role.
Auth MUST be a self-issued JWT delivered via secure, HTTP-only cookies (no
tokens in localStorage or JS-readable storage). At least one OAuth provider
(Google, Microsoft, or GitHub) MUST be integrated as a login path. The
School Statistics API endpoints are protected services like any other and
MUST NOT bypass this gate.

Auth and role checks MUST be implemented as a Higher-Order Function (HOF)
that wraps a route handler (e.g., `withAuth(handler)`,
`withRole('teacher')(handler)`) and returns a new handler. Inline
authentication or authorization checks written directly inside a route
handler's body are prohibited — a protected route is always the composition
of a HOF around a plain handler, never a handler that checks its own auth.

**Rationale**: SPECS.md explicitly calls out three distinct roles with
different permissions and requires all services to be protected; auth is
the seam where a CRUD app becomes a multi-tenant-by-role system, and getting
it wrong leaks student grades or lets students self-promote. A single
reusable HOF keeps every route's protection auditable in one place instead
of re-implemented — and potentially forgotten — per handler.

### III. Contract-Validated Boundaries

Every API input and output MUST be validated with Zod schemas at the
Fastify route boundary — no unchecked `any` crossing the wire. All database
access MUST go through Kysely's typed query builder; no raw string-
concatenated SQL. TypeScript strict mode applies repo-wide; the `any` type
is disallowed (per the provided ESLint config).

**Rationale**: Zod + Kysely + strict TS give compile-time and runtime
guarantees that match at the boundary; this is the cheapest way to catch
malformed grades, IDs, or role values before they reach the database.

### IV. Locked Dependency Set

Only dependencies already declared in `package.json` may be used to build
the application. Additional Radix UI primitives or shadcn components MAY be
installed when a required UI pattern (e.g., a table, a combobox) has no
existing equivalent in the current dependency set — and only those, not
unrelated libraries (state managers, alternate ORMs, alternate test
runners, etc.).

**Rationale**: SPECS.md Rules section is explicit and non-negotiable on
this; the dependency set was curated for the assessment and swapping it
undermines the point of the exercise.

### V. Production-Only Containerization; Raw Node for Local Dev

`docker-compose.yml` (and any production-specific compose override, e.g.
`docker-compose.prod.yml`) is a PRODUCTION deployment artifact only. The
entire stack MUST be buildable and runnable through a single root-level
Dockerfile plus that compose file, and production deployment MUST be
reachable through Docker Compose on a cloud instance fronted by an Nginx
reverse proxy with a Certbot-issued SSL certificate, per the Deployment
Guide.

Local development MUST NOT depend on Docker to run or iterate on the
application: developers run the app with a raw Node.js workflow
(`npm run dev` / equivalent scripts) directly on the host. Docker Compose
MUST NOT be required as a day-to-day local dev step.

**Rationale**: SPECS.md requires the project to be "fully tested,
Dockerized, and deployable" with CI/CD pushing images to Docker Hub, which
this principle preserves for production. Splitting dev from prod keeps the
inner dev loop fast (no image rebuilds) and matches how the app is actually
developed day to day, while production stays reproducible and
container-first.

### VI. Simplicity & Scope Discipline (YAGNI)

Build only the CRUD flows and endpoints defined in SPECS.md's Admin/
Teacher/Student feature lists and the School Statistics API table. Do not
add speculative roles, permission layers, or abstractions beyond the
three-role model. The chatbot extra-credit feature MUST be implemented as
an isolated, optional module (its own service/route) that does not
entangle with or gate core CRUD paths — its absence must not break the
core app.

**Rationale**: This is a scoped hiring assessment with a fixed feature
list; unscoped complexity costs review time without demonstrating more
capability, and an entangled extra-credit feature risks destabilizing the
graded core.

### VII. Recipe Pattern for Orchestration Code (NON-NEGOTIABLE)

Every API route handler and every Next.js `page.tsx` MUST read as a linear,
top-to-bottom "recipe" of clearly named steps — the body is an ordered
sequence of calls to helper functions, each doing one obvious thing, with
no inlined multi-step business logic. Real logic (validation, business
rules, data transformation, DB/service calls) MUST live in separate helper
functions the recipe calls out to, not inside the handler or page body
itself.

For API routes: a handler is the composition of the auth HOF (Principle
II) around a recipe-shaped function body — read the handler top to bottom
and understand what the route does without reading the helpers.

For Next.js pages: every `page.tsx` MUST be decomposed into a
recipe-style composition of components rather than one large body. Any
component used only by that page MUST live in a `components/` folder
colocated at the same directory level as the `page.tsx` that uses it (e.g.
`app/.../some-route/components/`) — not in a shared/global components
directory. Logic that isn't rendering (data fetching, formatting,
calculations) belongs in helper functions, not inlined in the page or its
colocated components.

**Rationale**: A recipe-shaped handler or page can be understood by
reading only its top-level body, without tracing into implementation
details — this is the primary readability bar for this codebase.
Colocating page-specific components keeps route-owned UI next to the route
that owns it instead of scattered through a shared tree, so a reviewer can
open one folder and see everything a page depends on.

## Technology Stack Constraints

The stack is fixed by SPECS.md and MUST NOT be substituted:

- **Frontend**: Next.js 15, React 19, TailwindCSS, Radix (or shadcn) UI
- **Backend**: Node.js, Fastify, TypeScript, Zod
- **Database**: PostgreSQL 17 via Kysely (typed query builder, not a
  higher-level ORM)
- **Caching**: Redis
- **Testing**: Vitest, @testing-library/react, Supertest, Playwright
- **CI/CD**: GitHub Actions, building and pushing images to Docker Hub
- **Containerization**: Docker & Docker Compose, single root Dockerfile —
  production deployment only (see Principle V); local development does not
  use Docker

Any deviation (different framework, different database, different test
runner) requires an explicit, documented exception in a plan's Complexity
Tracking section — it is not a default option.

## Development Workflow & Quality Gates

- A change MUST pass lint, typecheck, and the full test suite at 100%
  coverage before it is considered mergeable.
- Every new API route MUST be covered by: a Zod contract test, an
  integration test hitting it through Supertest, and — if it changes a
  user-facing flow — a Playwright E2E scenario.
- Every new API route MUST be wired through the auth HOF (Principle II) and
  written as a recipe of helper calls (Principle VII); reviewers MUST reject
  handlers with inline auth checks or inline business logic.
- Every new Next.js page MUST decompose into components under a colocated
  `components/` folder at the same level as its `page.tsx` (Principle VII).
- Secrets (JWT signing keys, OAuth client secrets, DB credentials) MUST be
  read from environment variables and MUST NOT be committed.
- A `.env.example` file MUST exist at the repository root, listing every
  environment variable the application reads with a placeholder or dummy
  value — never a real secret. Any change that introduces, renames, or
  removes an environment variable MUST update `.env.example` in the same
  change so a fresh clone can be configured by filling in the gaps.
- Database schema changes MUST ship as reviewable migrations, not ad-hoc
  manual DDL.
- Local development MUST run via a raw Node.js workflow (no Docker
  required); the production Docker build (`docker-compose` against the
  root Dockerfile) MUST succeed as part of CI before a change is considered
  deployable.

## Governance

This constitution supersedes ad-hoc practice for this repository. Any
amendment MUST update this file, state a rationale, and bump the version
per semantic versioning:

- **MAJOR**: backward-incompatible governance change or removal/redefinition
  of a principle (e.g., dropping the 100% coverage gate, removing RBAC).
- **MINOR**: a new principle or materially expanded guidance is added.
- **PATCH**: wording, clarification, or non-semantic fixes.

Every `/speckit-plan` invocation MUST pass its Constitution Check gate
against the seven Core Principles above before proceeding past Phase 0; any
violation MUST be justified in that plan's Complexity Tracking table or the
plan must be revised. SPECS.md remains the source of truth for concrete
feature scope and API shape; this constitution governs *how* that scope is
built and verified, not what the scope is.

**Version**: 1.1.0 | **Ratified**: 2026-07-10 | **Last Amended**: 2026-07-10
