# Static build of the SPA, served by `serve`. Built from the monorepo root:
#   docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
# Same rule as apps/api/Dockerfile: every workspace manifest must be here or
# --frozen-lockfile fails on an importer mismatch.
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/tsconfig/package.json ./packages/tsconfig/
COPY packages/eslint-config/package.json ./packages/eslint-config/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/e2e/package.json ./apps/e2e/
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
# Vite inlines VITE_* as string literals during `vite build`, so they have to exist as
# build args here — a runtime env var on the container would arrive too late to appear
# in the bundle. Railway passes service variables to the builder, but only ARGs declared
# in the Dockerfile are picked up.
ARG VITE_API_URL
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_DEV_LOGIN_ENABLED
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
ENV VITE_DEV_LOGIN_ENABLED=$VITE_DEV_LOGIN_ENABLED
RUN pnpm --filter @freitty/contracts build \
 && pnpm --filter @freitty/web build

FROM base AS runtime
ENV NODE_ENV=production
RUN npm install -g serve@14
COPY --from=build /app/apps/web/dist ./dist
# -s rewrites every unmatched path to index.html. Without it a direct hit on
# /orders/FR001676 is a 404 on static files, since the route only exists client-side.
CMD ["sh", "-c", "serve -s dist -l tcp://0.0.0.0:${PORT:-3000}"]
