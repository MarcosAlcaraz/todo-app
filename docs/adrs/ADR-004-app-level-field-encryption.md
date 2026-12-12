---
id: ADR-004
title: Encrypt user-written text in the API with AES-256-GCM
status: accepted
date: 2026-12-11
tier: 0
tags: [adr, tier-0]
---
## Context

A-034 and RN-019: list names, task titles and notes, subtask titles and tag names are stored
encrypted with authenticated encryption using a server key (`DATA_ENCRYPTION_KEY`, A-032). The
criteria demand that the text is not readable in rows or in `pg_dump` (AC-30.6.1, AC-30.6.2), that
tampering is detected and logged (AC-30.6.4), and that the API refuses to start without a valid key
(AC-30.6.5). US 30.4 still needs case- and accent-insensitive search inside a list (AC-30.4.5), and
D-013 caps a list at 2 000 tasks.

## Decision

- Encryption in the API (`apps/api/src/lib/crypto.ts`) with Node's `crypto`: AES-256-GCM, a random
  96-bit IV per value, the 128-bit tag, and associated data `<table>.<column>:<row id>` so a
  ciphertext cannot be moved to another row or column. Stored as text
  `v1.<base64url iv>.<base64url ciphertext+tag>` in `*_enc` columns; the `v1` prefix allows key
  rotation later.
- `DATA_ENCRYPTION_KEY` is 32 random bytes in base64; config validation rejects missing or
  wrong-length keys at startup.
- Decryption failure ⇒ log an error with table, column and row id (never the value) and treat the
  row as unreadable: the API returns a 500-class error for a single resource and omits the row in
  collections.
- Search: the API loads the list's tasks (bounded by D-013), decrypts, normalizes with
  `String.prototype.normalize('NFD')` + diacritic removal + lowercase, and filters in memory. No
  blind index.
- Non-text fields (ids, positions, flags, timestamps, colors) stay in clear for ordering and
  querying.

## Consequences

A database or backup leak does not expose user text without the key; anyone with the API host and
`.env` can still read it (threat model: disk, dump and backup exposure, not a compromised API).
SQL cannot sort or search by encrypted columns. Losing `DATA_ENCRYPTION_KEY` loses the data, so
setup docs must tell operators to back it up apart from the database backups.

## Alternatives considered

- `pgcrypto` in SQL: the key would travel in queries and logs; rejected.
- Full-disk/TDE encryption only: `pg_dump` would still be in clear, failing AC-30.6.2.
- Deterministic encryption or blind indexes for search: leaks equality and is not needed at 2 000
  tasks per list.
