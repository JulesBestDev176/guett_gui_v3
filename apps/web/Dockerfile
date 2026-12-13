# syntax=docker/dockerfile:1.7
# Image de l'app web : PWA statique (build production, budgets vérifiés) servie par Caddy.
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
ENV NX_DAEMON=false NX_NO_CLOUD=true
RUN npx nx build web --configuration=production --skip-nx-cache && node tools/check-bundle.mjs dist/apps/web/browser

FROM caddy:2-alpine
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/dist/apps/web/browser /srv
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/healthz || exit 1
