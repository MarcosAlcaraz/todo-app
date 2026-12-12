---
id: ADR-001
title: Use a pnpm monorepo with apps/api, apps/web, apps/admin and packages/shared
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

A-001 fixes the stack: TypeScript on Node.js 22, Fastify API, React + Vite web (PWA) and admin
panel, PostgreSQL 16 with Drizzle, pnpm workspaces, Vitest and Playwright. D-001 and A-015 require
the admin panel to be a separate app on its own subdomain. The changes plan (mvp-foundation) names
`apps/api`, `apps/web`, `apps/admin` and `packages/shared`. AC-10.1.2 requires `pnpm lint`,
`pnpm build` and `pnpm test` at the root to exit 0.

## Decision

One public repo, pnpm workspaces (`apps/*`, `packages/*`), exact dependency versions and a single
lockfile. TypeScript strict everywhere through `tsconfig.base.json`; each app keeps its own
`tsconfig.json`. Root scripts: `pnpm build` (`pnpm -r build`, topological), `pnpm lint` (ESLint flat
config + Prettier check), `pnpm test` (one `vitest run` with projects `api`, `shared`, `web`,
`admin`), `pnpm e2e` (Playwright). `@todo/shared` is consumed from source through aliases in Vite and
Vitest, and from its `dist/` by the API at runtime. TypeScript stays on 6.0.x because typescript-eslint
8 does not support TypeScript 7 yet. Harness-owned paths (`.forge/harness-paths.json`) are ignored by
ESLint and Prettier.

## Consequences

One install and one CI job cover the three apps; contracts shared through `packages/shared` cannot
drift. All apps upgrade dependencies together. The admin panel and the web app never import each
other. Adding another app (the future mobile client) is a new `apps/*` member.

## Alternatives considered

- Separate repos per app: more CI and versioning overhead for a single developer; rejected.
- Turborepo/Nx on top of pnpm: caching not needed at this size; can be added later without moving code.
