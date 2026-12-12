# Web PWA: static build served by Caddy as a non-root user on 8080.
# Build context: the repository root (see docker-compose.prod.yml).
FROM node:22-alpine AS build
ENV CI=true
WORKDIR /app
RUN corepack enable
COPY . .
# The Android app (apps/mobile) is not part of any server image.
RUN pnpm install --frozen-lockfile --filter '!@todo/mobile'
# The Turnstile site key is public and baked into the bundle at build time (optional).
ARG VITE_TURNSTILE_SITE_KEY=
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
RUN pnpm --filter @todo/shared build && pnpm --filter @todo/web build

FROM caddy:2-alpine AS runtime
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
COPY docker/static.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
USER 10001:10001
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
