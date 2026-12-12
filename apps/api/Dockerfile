# Build context: the repository root (see docker-compose.yml).
FROM node:22-alpine AS build
ENV CI=true
WORKDIR /app
RUN corepack enable
COPY . .
# The Android app (apps/mobile) is not part of any server image.
RUN pnpm install --frozen-lockfile --filter '!@todo/mobile'
RUN pnpm --filter @todo/shared build && pnpm --filter @todo/api build

# PostgreSQL 16 client tools, same major as the server (Alpine no longer packages them).
FROM postgres:16-alpine AS pgclient

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
# Admin backups (list, back up now, restore): pg_dump/psql 16, their libraries and the shared
# scripts. The version check fails the build if the copied binaries cannot load.
COPY --from=pgclient /usr/local/bin/pg_dump /usr/local/bin/psql /usr/local/bin/
COPY --from=pgclient /usr/local/lib/libpq.so.5* /usr/local/lib/
RUN apk add --no-cache bash openssl libedit ncurses-libs krb5-libs libldap zstd-libs lz4-libs zlib \
  && pg_dump --version && psql --version \
  && mkdir /backups \
  && chown node:node /backups
COPY --chmod=0755 scripts/backup.sh scripts/restore-backup.sh /usr/local/bin/
WORKDIR /app
COPY --from=build --chown=node:node /app /app
USER node
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["node", "dist/server.js"]
