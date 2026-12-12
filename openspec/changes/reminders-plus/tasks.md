# Tasks: reminders-plus

- [x] 1.1 API: recordatorios relativos y posponer
  - **Change:** reminders-plus
  - **Spec:** `openspec/changes/reminders-plus/specs/reminders-plus.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2
  - **Acceptance:** R1.1, R1.2, R1.3, R2.1
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** Migración 0009, `relative.ts`, `PUT` con `beforeDue`, `snooze`, recálculo al cambiar la fecha y en la repetición.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/reminders-plus.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: preferencias y recordatorio por defecto
  - **Change:** reminders-plus
  - **Spec:** `openspec/changes/reminders-plus/specs/reminders-plus.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R3
  - **Acceptance:** R3.1
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** `GET/PATCH /me/preferences`; el por defecto al crear o fechar tareas.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/reminders-plus.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: relativos, posponer, ajustes y contador
  - **Change:** reminders-plus
  - **Spec:** `openspec/changes/reminders-plus/specs/reminders-plus.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2, US R3, US R4
  - **Acceptance:** R1.1, R2.1, R3.1, R4.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Botones en `ReminderSection`, acción en el service worker, `/settings`, `setAppBadge`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/reminders src/features/settings
  - **mockup_ref:** n/a

- [x] 1.4 Android: relativos, posponer, ajustes y contador
  - **Change:** reminders-plus
  - **Spec:** `openspec/changes/reminders-plus/specs/reminders-plus.md`
  - **Spec wave slice:** n/a
  - **Stories:** US R1, US R2, US R3, US R4
  - **Acceptance:** R1.1, R2.1, R3.1, R4.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Chips en `ReminderSection`, categoría con «Posponer», `ReminderSettings` en Cuenta, `setBadgeCountAsync`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/reminders.test.ts && corepack pnpm --filter @todo/mobile typecheck
  - **mockup_ref:** n/a
