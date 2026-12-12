---
id: ADR-006
title: Run everything with Docker Compose behind a Caddy proxy, Cloudflare optional
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

`deployment`: provider `local`, environment `local`, IaC `docker-compose` (A-002). D-014: in
production the whole stack (api, web, admin, PostgreSQL, proxy, cloudflared, backup) runs on
one self-hosted server; Caddy serves the web on its public host (e.g. tareas.example.com) with
`/api` routed to the API and the admin on its own host (e.g. tareas-admin.example.com); cloudflared
only points at the proxy. A-033: anyone can run
an instance without Cloudflare. A-023: daily encrypted backups at 03:00 (newest 10 kept, restorable from the admin panel) on a local
volume. D-011: dev ports API 3000, web 5183, admin 5174, PostgreSQL 5432 published on 127.0.0.1.
D-017: the reminder scheduler checks every 30 seconds.

## Decision

- `docker-compose.yml` (dev, mvp-foundation): `db` (postgres:16) and `api`, ports bound to
  `127.0.0.1`.
- `docker-compose.prod.yml` (mvp-production): `db`, `api`, `web`, `admin` (static builds served by
  the proxy image or tiny static servers), `proxy` (Caddy; host-based routing; `http://localhost`
  serves the web when no domain is configured), `cloudflared` under a Compose profile or with a
  start guard so it does not start without `CLOUDFLARE_TUNNEL_TOKEN`, and `backup` (pg_dump |
  gzip | encrypted with `BACKUP_ENCRYPTION_KEY`, keeps the newest 10; the API mounts the same volume for the admin backups page). Only the proxy publishes a
  port. Images run as non-root (AC-70.2.4). Logging driver `json-file` with 10 MB × 3 (A-021).
- The reminder scheduler runs inside the API process (`setInterval` 30 s, a PostgreSQL advisory
  lock around each tick), not as a separate service.

## Consequences

One host, one `docker compose up`. No horizontal scaling; the advisory lock keeps a second API
replica from double-sending. Backups on the same disk do not survive a disk failure (accepted in
A-023).

## Alternatives considered

- Nginx/Traefik as proxy: Caddy's config is shorter and D-014 already names it.
- A separate worker container for reminders: more moving parts for a 30-second loop.
