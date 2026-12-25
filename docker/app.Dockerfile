# Nawba application images. Targets: api, tools (migrations and first setup), web.
# Every stage installs from package-lock.json, and no runtime image needs the
# internet once it is built.
FROM node:24.24.0-alpine3.25 AS base
RUN apk add --no-cache openssl
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 \
    npm_config_audit=false npm_config_fund=false npm_config_update_notifier=false
WORKDIR /app

FROM base AS manifests
RUN apk add --no-cache util-linux-misc
COPY docker/tools/capped.sh /usr/local/bin/capped
RUN sed -i 's/\r$//' /usr/local/bin/capped && chmod 755 /usr/local/bin/capped
ARG BUILD_CPUS=
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

# Full install, used only to compile.
FROM manifests AS source
RUN --mount=type=cache,target=/root/.npm capped npm ci
COPY prisma prisma
COPY packages packages
RUN npx prisma generate && capped npm run build -w @nawba/shared

FROM source AS api-build
COPY apps/api apps/api
RUN capped npm run build -w @nawba/api

FROM source AS web-build
COPY scripts scripts
COPY apps/web apps/web
RUN capped node scripts/build-web-package.mjs

# Production dependencies of the API only. npm keeps the Prisma CLI because it
# is an optional peer of the client; the server does not use it. The client
# also ships WebAssembly engines for edge runtimes and other databases.
FROM manifests AS api-deps
RUN --mount=type=cache,target=/root/.npm \
    capped npm ci --omit=dev --ignore-scripts -w @nawba/api -w @nawba/shared \
    && rm -rf node_modules/prisma node_modules/@prisma/engines node_modules/typescript \
      node_modules/effect node_modules/fast-check \
      node_modules/@prisma/client/runtime/query_*_bg.*

# Root tooling: Prisma CLI for migrations and tsx for the demo seed.
FROM manifests AS tools-deps
RUN --mount=type=cache,target=/root/.npm \
    capped npm ci --workspaces=false \
    && rm -rf node_modules/typescript node_modules/prettier node_modules/concurrently

FROM base AS api
ENV NODE_ENV=production PORT=3001
COPY --from=api-deps /app ./
COPY --from=source /app/node_modules/.prisma node_modules/.prisma
COPY --from=source /app/packages/shared/dist packages/shared/dist
COPY --from=api-build /app/apps/api/dist apps/api/dist
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:3001/api/health/ready || exit 1
CMD ["node", "apps/api/dist/main.js"]

# Same layers as the API, plus the tools that only run at setup time.
FROM api AS tools
USER root
COPY --from=tools-deps /app/node_modules node_modules
COPY prisma prisma
COPY apps/api/prisma apps/api/prisma
# The demo seed reuses the attendance calculations of the API.
COPY apps/api/src apps/api/src
COPY scripts/app-role.mjs scripts/bootstrap-production.mjs scripts/permissions.json scripts/demo-tamper.mjs scripts/
COPY packages/shared/src packages/shared/src
COPY docker/tools/setup.sh /usr/local/bin/nawba-setup
RUN sed -i 's/\r$//' /usr/local/bin/nawba-setup && chmod 755 /usr/local/bin/nawba-setup
USER node
HEALTHCHECK NONE
ENTRYPOINT ["nawba-setup"]
CMD ["migrate"]

FROM base AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=web-build /app/apps/web/.next-package/standalone ./
RUN mkdir -p apps/web/.next-package/cache && chown node:node apps/web/.next-package/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/login || exit 1
CMD ["node", "apps/web/server.js"]
