---
id: ADR-005
title: Version Drizzle SQL migrations and apply them when the API starts
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

A-001 fixes Drizzle ORM on PostgreSQL 16. D-015 requires migrations to be applied automatically at
API start (before creating the first admin, A-013), locally and in production, so that
`docker compose up -d` works on an empty database (AC-10.1.1, AC-20.3.1, AC-70.2.2).

## Decision

- Schema in TypeScript under `apps/api/src/db/` (`schema.ts` re-exports one file per domain).
- `pnpm db:generate` (`drizzle-kit generate`) writes SQL migrations to `apps/api/drizzle/`, which
  are committed and never edited by hand after merge. `drizzle-kit push` is not used.
- `server.ts` runs `migrate()` from `drizzle-orm/node-postgres/migrator` with `migrationsFolder`
  pointing at `apps/api/drizzle` (copied into the API image), then seeds the admin, then listens.
  A failed migration stops the process with a non-zero exit.
- `pnpm db:migrate` (`drizzle-kit migrate`) remains available for manual runs.
- Driver: `pg` (node-postgres) pool.

## Consequences

Each change that alters the schema ships its generated migration in the same PR. Rollback is a new
forward migration. Several API replicas would race on startup migrations; the MVP runs one.

## Alternatives considered

- A separate migrate container or manual step: contradicts D-015.
- Prisma or TypeORM: excluded by A-001.
