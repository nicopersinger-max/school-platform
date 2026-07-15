# syntax=docker/dockerfile:1
#
# Single root-level Dockerfile building every service (Constitution
# Principle V). `docker-compose.prod.yml` builds the `api` and `web`
# services from the `api`/`web` targets below.

FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

FROM deps AS build
# NEXT_PUBLIC_* vars used in component code (not next.config.js) are
# inlined by Next.js at build time, so this one must be a build ARG —
# setting it as a docker-compose runtime `environment:` value on the web
# service would silently have no effect.
ARG NEXT_PUBLIC_CHATBOT_ENABLED=false
ENV NEXT_PUBLIC_CHATBOT_ENABLED=${NEXT_PUBLIC_CHATBOT_ENABLED}
COPY . .
RUN npm run build --workspace=@school-portal/shared
RUN npm run build --workspace=@school-portal/api
RUN npm run build --workspace=@school-portal/web

# ---- api runtime image ----
FROM base AS api
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/server.js"]

# ---- web runtime image ----
# apps/web only ever imports @school-portal/shared as types (erased at
# compile time), so Next's standalone output — traced independently of
# the api's dependency graph — needs no shared-package files copied in.
FROM base AS web
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node", "server.js"]
