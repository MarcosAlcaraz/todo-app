# Admin panel: static build served by Caddy as a non-root user on 8080.
# Build context: the repository root (see docker-compose.prod.yml).
FROM node:22-alpine AS build
ENV CI=true
WORKDIR /app
RUN corepack enable
COPY . .
# The Android app (apps/mobile) is not part of any server image.
RUN pnpm install --frozen-lockfile --filter '!@todo/mobile'
RUN pnpm --filter @todo/shared build && pnpm --filter @todo/admin build

FROM caddy:2-alpine AS runtime
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
COPY docker/static.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/admin/dist /srv
USER 10001:10001
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
