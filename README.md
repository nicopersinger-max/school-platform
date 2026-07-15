# School Portal

A Canvas-style school portal for Admins, Teachers, and Students, built for the
Concentrate.ai hiring assessment. Full requirements are in [SPECS.md](./SPECS.md);
the spec-driven design docs (constitution, spec, plan, tasks, quickstart) live
under [specs/001-school-portal-crud/](./specs/001-school-portal-crud/).

## Stack

- **apps/web** — Next.js 15 / React 19, Tailwind CSS, hand-rolled shadcn-style
  UI primitives (Radix + cva)
- **apps/api** — Fastify, Kysely over PostgreSQL 17, Redis (ioredis) for stats
  response caching
- **packages/shared** — Zod schemas and types shared between web and api
- Auth: self-issued JWT (access + refresh) in httpOnly cookies, plus Google
  OAuth
- Testing: Vitest (`@vitest/coverage-v8`, 100% lines/branches/functions/statements
  enforced) + Playwright E2E
- Extra credit: an isolated chatbot endpoint/widget backed by the Anthropic API

## Prerequisites

- Node.js >= 20, npm >= 10
- Docker & Docker Compose (for local Postgres/Redis, and for production
  deployment — see [constitution](./.specify/memory/constitution.md) Principle V)

## Local development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the env file:

   ```bash
   cp .env.example .env
   ```

   `.env` lives at the repo root and is the single source of truth for both
   `apps/api` and `apps/web`. Minimum content to get a working local stack
   (the JWT/cookie secrets below are placeholders — generate your own, e.g.
   `openssl rand -hex 32`):

   ```bash
   NODE_ENV=development
   PORT=4000
   WEB_PORT=3000

   DATABASE_URL=postgres://postgres:postgres@localhost:5432/concentrate-quiz
   REDIS_URL=redis://localhost:6379

   JWT_ACCESS_SECRET=replace-with-a-long-random-hex-string
   JWT_REFRESH_SECRET=replace-with-a-different-long-random-hex-string
   COOKIE_SECRET=replace-with-another-long-random-hex-string

   # Optional — leave blank to disable Google sign-in
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   GOOGLE_REDIRECT_URI=http://localhost:4000/api/v0/auth/google/callback

   NEXT_PUBLIC_API_URL=http://localhost:4000

   # Optional — extra-credit chatbot, isolated: leave off to disable
   ANTHROPIC_API_KEY=
   ANTHROPIC_MODEL=claude-sonnet-5
   NEXT_PUBLIC_CHATBOT_ENABLED=false
   ```

   `apps/api` loads this file itself (via Node's `--env-file-if-exists`), no
   manual exporting needed for `npm run dev`/`start`/`db:migrate`/`db:seed`.
   Vitest does **not** load it automatically — source it into your shell
   first for test/coverage runs:

   ```bash
   set -a && source .env && set +a
   ```

3. Start Postgres + Redis:

   ```bash
   docker compose up -d
   ```

4. Migrate and seed the database:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   Seeds one Admin account (credentials also printed to stdout):

   | Field | Value |
   | --- | --- |
   | Email | `admin@school-portal.local` |
   | Password | `ChangeMe123!` |

   Override with `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` env vars before
   seeding if you want different credentials.

5. Run apps/web and apps/api together in dev mode:

   ```bash
   npm run dev
   ```

   apps/web is on `http://localhost:3000`, apps/api on `http://localhost:4000`.
   Sign in with the seeded Admin credentials above, then use the Admin UI to
   create Teacher/Student accounts.

## Scripts (run from the repo root)

| Script | What it does |
| --- | --- |
| `npm run dev` | Runs apps/web + apps/api concurrently |
| `npm run build` | Builds packages/shared, apps/api, apps/web |
| `npm run lint` | ESLint across the monorepo |
| `npm run typecheck` | `tsc --noEmit` for apps/api and apps/web |
| `npm run test:unit` | Vitest (unit + integration + component) across workspaces |
| `npm run test:e2e` | Playwright E2E across all five user stories |
| `npm run test` | `test:unit` + `test:e2e` |
| `npm run coverage` | Vitest with coverage; fails below 100% on any metric |
| `npm run db:migrate` | Runs Kysely migrations against `DATABASE_URL` |
| `npm run db:seed` | Seeds the Admin account |

`test:unit`, `test:e2e`, `test`, and `coverage` need Postgres/Redis up
(`docker compose up -d`), the schema migrated/seeded, and `.env` sourced into
the shell (step 2 above) — unlike `apps/api`'s own dev/start/migrate/seed
scripts, Vitest doesn't load `.env` on its own.

## Manual walkthrough

[specs/001-school-portal-crud/quickstart.md](./specs/001-school-portal-crud/quickstart.md)
has a step-by-step validation script across all 5 user stories (Admin,
Teacher, Student, Stats API, Chatbot).

## Production deployment

A single multi-stage root [Dockerfile](./Dockerfile) builds `api` and `web`
runtime targets. [docker-compose.prod.yml](./docker-compose.prod.yml) runs
Postgres, Redis, a one-shot `migrate` job, `api`, `web`, and Nginx (with
Certbot for TLS) — see the constitution's Principle V and
[deploy/nginx.conf](./deploy/nginx.conf) for the reverse-proxy config.
`.github/workflows/ci.yml` lints, typechecks, tests with 100% coverage
enforcement, runs E2E, builds both Docker targets, and pushes images to
Docker Hub on `main`.
