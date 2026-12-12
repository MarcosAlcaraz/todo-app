# Tasks: focus-timer

- [x] 1.1 Compartido: lógica del temporizador
  - **Change:** focus-timer
  - **Spec:** `openspec/changes/focus-timer/specs/focus-timer.md`
  - **Spec wave slice:** n/a
  - **Stories:** US F1
  - **Acceptance:** F1.1, F1.2, F1.3
  - **Owner profile:** fullstack
  - **Dependencies:** none
  - **Definition of done:** `focus.ts` con estado puro, fases y validación de lo guardado.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project shared packages/shared/src/focus.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: sesiones y estadísticas de enfoque
  - **Change:** focus-timer
  - **Spec:** `openspec/changes/focus-timer/specs/focus-timer.md`
  - **Spec wave slice:** n/a
  - **Stories:** US F3
  - **Acceptance:** F3.1
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** Migración 0010, `POST /focus/sessions`, `GET /focus/stats`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/focus.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: página de enfoque
  - **Change:** focus-timer
  - **Spec:** `openspec/changes/focus-timer/specs/focus-timer.md`
  - **Spec wave slice:** n/a
  - **Stories:** US F1, US F2, US F3
  - **Acceptance:** F1.1, F1.2, F1.3, F2.1, F3.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** `/focus`, enlaces, persistencia, aviso al terminar.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/focus
  - **mockup_ref:** n/a

- [x] 1.4 Android: pantalla de enfoque
  - **Change:** focus-timer
  - **Spec:** `openspec/changes/focus-timer/specs/focus-timer.md`
  - **Spec wave slice:** n/a
  - **Stories:** US F1, US F2, US F3
  - **Acceptance:** F1.1, F1.2, F1.3, F2.1, F3.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Pantalla `focus`, fila en listas, botón en la tarea, notificación del final de fase.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a
