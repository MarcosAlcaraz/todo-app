# Tasks: recurring-tasks

- [x] 1.1 Reglas compartidas
  - **Change:** recurring-tasks
  - **Spec:** `openspec/changes/recurring-tasks/specs/recurring-tasks.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1
  - **Acceptance:** R1.1, R1.2
  - **Owner profile:** fullstack
  - **Dependencies:** none
  - **Definition of done:** `recurrence.ts` (validar, siguiente fecha, máscara, nombres) probado.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project shared test/recurrence.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: columnas, validación y siguiente ocurrencia
  - **Change:** recurring-tasks
  - **Spec:** `openspec/changes/recurring-tasks/specs/recurring-tasks.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2
  - **Acceptance:** R1.1, R2.1, R2.2
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** Migración 0008; `recurrence` en el DTO y en PATCH/POST; crear al completar y retirar al reabrir en la misma transacción; `shiftDaysInZone`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/recurring.test.ts test/zoned.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: editor de repetición
  - **Change:** recurring-tasks
  - **Spec:** `openspec/changes/recurring-tasks/specs/recurring-tasks.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2
  - **Acceptance:** R1.1, R1.2, R2.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.2
  - **Definition of done:** Repetir, Cada y días; chip 🔁; recarga tras completar una recurrente.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/tasks/schedule.test.tsx
  - **mockup_ref:** n/a

- [x] 1.4 Android: editor de repetición
  - **Change:** recurring-tasks
  - **Spec:** `openspec/changes/recurring-tasks/specs/recurring-tasks.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2
  - **Acceptance:** R1.1, R1.2, R2.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.2
  - **Definition of done:** Preajustes, contador y días; texto 🔁; recarga tras completar.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a
