# Multi-stage build for the NestJS API. Built from the monorepo root:
#   docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
# Every workspace member's manifest must be present or --frozen-lockfile fails on
# an importer mismatch: add a line here whenever a package is added to the workspace.
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/eslint-config/package.json ./packages/eslint-config/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/e2e/package.json ./apps/e2e/
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
# prisma.config.ts and prisma/seed.ts both call process.loadEnvFile('.env'), which
# throws ENOENT when the file is absent. The image gets its configuration from real
# container env vars, so an empty file is what satisfies that call without shadowing them.
RUN touch apps/api/.env
# prisma.config.ts resolves datasource.url eagerly, so `prisma generate` refuses to run
# without DATABASE_URL even though it never opens a connection. Scoped to this stage:
# the runtime stage is built FROM base, so this placeholder is not in the final image.
ENV DATABASE_URL=postgresql://placeholder:placeholder@127.0.0.1:5432/placeholder
RUN pnpm --filter @freitty/contracts build \
 && pnpm --filter @freitty/api exec prisma generate \
 && pnpm --filter @freitty/api build

# `pnpm deploy` writes a self-contained tree: @freitty/api, its production
# dependencies and the built @freitty/contracts, with nothing the web and e2e
# workspaces dragged into the shared pnpm store. Prisma Client is regenerated
# inside that tree because `prisma generate` writes into whichever copy of
# @prisma/client the resolver finds, and /out has its own.
RUN pnpm --filter @freitty/api deploy --prod --legacy /out \
 && cd /out \
 && pnpm exec prisma generate

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /out /app
EXPOSE 3001
# The seed truncates every table before reinserting, so it must never run unattended on
# a populated database: it is opt-in per deploy via SEED_ON_BOOT, never automatic.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && if [ \"$SEED_ON_BOOT\" = \"true\" ]; then pnpm exec prisma db seed; fi && exec node dist/main.js"]
