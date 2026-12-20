# KidSpot API image. Build context = repository root:
#   docker build -f services/api/Dockerfile -t kidspot-api .
# Only the api + shared-types workspaces are installed (`npm ci --workspace ...`),
# so apps/web and the mobile app are not needed in the build context.

ARG NODE_IMAGE=node:22-alpine

# ── deps: all dependencies of the api + shared-types workspaces ─────────────
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared-types/package.json packages/shared-types/
COPY services/api/package.json services/api/
RUN npm ci --workspace @kidspot/api --workspace @kidspot/shared-types --ignore-scripts

# ── build: compile shared-types and the API ─────────────────────────────────
FROM deps AS build
COPY packages/shared-types packages/shared-types
COPY services/api services/api
RUN npm run build --workspace @kidspot/shared-types \
 && npm run build --workspace @kidspot/api

# ── prod-deps: production dependencies only ─────────────────────────────────
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared-types/package.json packages/shared-types/
COPY services/api/package.json services/api/
RUN npm ci --omit=dev --workspace @kidspot/api --workspace @kidspot/shared-types --ignore-scripts \
 && npm cache clean --force

# ── runtime ─────────────────────────────────────────────────────────────────
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app/services/api

COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
# npm nests some api deps (e.g. @nestjs/typeorm) under the workspace when versions conflict.
COPY --from=prod-deps --chown=node:node /app/services/api/node_modules /app/services/api/node_modules
COPY --from=build --chown=node:node /app/packages/shared-types/package.json /app/packages/shared-types/package.json
COPY --from=build --chown=node:node /app/packages/shared-types/dist /app/packages/shared-types/dist
COPY --from=build --chown=node:node /app/services/api/package.json ./package.json
COPY --from=build --chown=node:node /app/services/api/dist ./dist

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Migrations: docker run --rm --env-file .env kidspot-api node dist/database/run-migrations.js up
CMD ["node", "dist/main.js"]
