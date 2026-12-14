# syntax=docker/dockerfile:1.7
# Image de l'API : construite dans le monorepo, dépendances épinglées (tools/docker/api-runtime-manifest.mjs), exécution non root.
# Au démarrage : migrations (prisma migrate deploy) puis données de référence idempotentes (seed.js), puis l'API.
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
ENV NX_DAEMON=false NX_NO_CLOUD=true
RUN cd apps/api && DATABASE_URL=postgresql://build@localhost/build npx prisma generate \
  && cd ../.. && npx nx build api --configuration=production --skip-nx-cache \
  && node tools/docker/api-runtime-manifest.mjs \
  && cd dist/apps/api && npm install --package-lock-only --omit=dev --no-audit --no-fund

FROM ${NODE_IMAGE} AS runtime
ARG APP_VERSION=dev
ENV NODE_ENV=production APP_VERSION=${APP_VERSION}
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build /repo/dist/apps/api/package.json /repo/dist/apps/api/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /repo/dist/apps/api ./
COPY --from=build /repo/apps/api/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build /repo/apps/api/prisma/migrations ./prisma/migrations
COPY --from=build /repo/apps/api/prisma.config.ts ./prisma.config.ts
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npx prisma migrate deploy && node seed.js && exec node main.js"]
