---
id: ADR-003
title: Use database-backed sessions and opaque revocable tokens with argon2id
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

RN-004 and A-009: web uses an HttpOnly session cookie valid 30 days and renewed with use; mobile
uses a 15-minute access token and a 30-day rotating refresh token. A-014 requires that disabling a
user or resetting their password cuts access immediately, so every request is checked against the
database. A-016 fixes CSRF protection as `SameSite=Lax` plus an `Origin` check. A-008 fixes the
password policy (10–128 chars, top-10 000 common passwords rejected) and RN-002 the hash
(argon2id). A-010 fixes the login lockout (5 failures in 15 min ⇒ 15 min). A-015 separates admin
and web sessions. A-017/A-018 add password change and expiring temporary passwords.

## Decision

- Passwords: argon2id via the `argon2` package with OWASP parameters; common-password list shipped
  as a static file in `apps/api`.
- Sessions table in PostgreSQL. Session and token secrets are 32 random bytes; only their
  HMAC-SHA256 (key `TOKEN_SECRET`) is stored. Web and admin get a host-only cookie (`HttpOnly; Secure; SameSite=Lax; Path=/`), with
  different cookie names (`todo_session`, `todo_admin_session`); an admin session requires role
  `admin`. Sliding expiry of 30 days, refreshed at most once per hour per session.
- Mobile: `POST /api/v1/auth/token` returns an opaque access token (15 min) and a refresh token
  (30 days) bound to a session row; `POST /api/v1/auth/refresh` rotates the refresh token and
  revokes its whole family on reuse. No JWT: an opaque token is checked against the database
  anyway (A-014), so signing adds nothing.
- Every authenticated request loads session + user in one query; a disabled user, an expired or
  revoked session answers 401 (403 at login for disabled users, AC-50.2.2). The same lookup
  updates `last_access_at` at most once per minute (A-021).
- State-changing requests with a cookie must carry an `Origin` equal to the configured public
  origin(s); otherwise 403.
- Login throttling in `login_throttle` keyed by normalized username, whether or not it exists.

## Consequences

One extra indexed query per request, acceptable at this scale. Logout, disable, password reset
and password change revoke credentials instantly by deleting session rows. `SESSION_SECRET` signs
the cookie value (`@fastify/cookie`); `TOKEN_SECRET` is the HMAC key for stored session and token
hashes. Rotating `TOKEN_SECRET` logs everyone out.

## Alternatives considered

- Stateless JWT access tokens: would keep working up to 15 minutes after disable, contradicting
  A-014.
- CSRF tokens: unnecessary given A-016.
