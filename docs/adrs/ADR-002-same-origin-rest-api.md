---
id: ADR-002
title: Serve a versioned REST API under /api/v1 on the same origin as each frontend
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

D-001 puts the API under `/api/v1` on the web's domain to avoid CORS and third-party cookies.
A-015 gives the admin panel (its own subdomain, e.g. tareas-admin.example.com) its own cookie and has the proxy of the
admin subdomain route `/api` to the same API. D-014 puts a Caddy proxy in front of web, admin and
API in production. The acceptance criteria name REST paths (`/api/v1/health`, `/api/v1/auth/*`,
`/api/v1/lists/{id}`, `/api/v1/tasks/{id}`, `/api/v1/admin/*`, `/api/v1/push/subscriptions`), and a
future mobile app consumes the same API with bearer tokens (RN-004).

## Decision

A single Fastify application exposes JSON REST endpoints under `API_PREFIX = /api/v1`
(`packages/shared`). Each domain is a Fastify plugin under `apps/api/src/modules/<domain>/`,
registered in `buildApp()`. Request and response bodies are validated with Fastify JSON schemas.
Web and admin call relative `/api/v1/...` URLs: in development Vite proxies `/api` to
`127.0.0.1:3000` (D-011); in production Caddy routes `/api/*` of both hosts to the API. CORS stays
disabled (same origin); the only cross-origin client is the mobile app, which uses
`Authorization: Bearer`. Errors use one shape `{ "error": { "code", "message" } }` with the status
codes of the criteria (400 bad input/Turnstile, 401, 403, 404 for resources of other users, 409,
422 validation/quotas, 429).

## Consequences

Cookies are first-party and host-only per frontend, so web and admin sessions never mix. Resources
of other users answer 404 (not 403) so existence is not revealed (AC-30.1.3, AC-30.5.2). A breaking
API change needs `/api/v2`.

## Alternatives considered

- GraphQL or tRPC: no client requirement for it, and the criteria are written against REST paths.
- Separate API domain with CORS: needs third-party-style cookies and CSRF tokens; rejected by D-001.
