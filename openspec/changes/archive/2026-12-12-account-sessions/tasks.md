# Tasks: account-sessions

- [x] 1.1 API: sesiones con dispositivo
  - **Change:** account-sessions
  - **Spec:** `openspec/changes/account-sessions/specs/account-sessions.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1
  - **Acceptance:** S1.1
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** Migración 0011, etiqueta del dispositivo, `GET /me/sessions`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/sessions.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: cerrar sesiones
  - **Change:** account-sessions
  - **Spec:** `openspec/changes/account-sessions/specs/account-sessions.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S2
  - **Acceptance:** S2.1
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** `DELETE /me/sessions/:id`, `POST /me/sessions/revoke-others`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/sessions.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: sesiones y cerrar sesión
  - **Change:** account-sessions
  - **Spec:** `openspec/changes/account-sessions/specs/account-sessions.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2
  - **Acceptance:** S1.1, S2.1, S2.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** `SessionsSection` en Ajustes con «Cerrar sesión aquí».
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/settings
  - **mockup_ref:** n/a

- [x] 1.4 Android: sesiones en Cuenta
  - **Change:** account-sessions
  - **Spec:** `openspec/changes/account-sessions/specs/account-sessions.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2
  - **Acceptance:** S1.1, S2.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Etiqueta del teléfono al iniciar sesión y `SessionsSettings`.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm exec vitest run --project mobile src/lib/session.test.ts
  - **mockup_ref:** n/a
