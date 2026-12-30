# Tools for scripts/ci-local.sh: Node 22, pnpm, browsers (Chromium and WebKit) and pg_dump 16.
# Keep the Playwright version equal to the one in package.json.
FROM node:22-bookworm-slim AS node

FROM mcr.microsoft.com/playwright:v1.65.2-noble
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -sf ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && npm install -g pnpm@12.18.0 \
  && apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client-16 \
  && rm -rf /var/lib/apt/lists/*
ENV CI=true npm_config_store_dir=/pnpm-store
WORKDIR /repo
