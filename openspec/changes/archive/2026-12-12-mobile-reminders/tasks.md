# Tasks: mobile-reminders

- [x] 3.1 Lógica de sincronización y cliente de recordatorios
  - **Change:** mobile-reminders
  - **Spec:** `openspec/changes/mobile-reminders/specs/mobile-reminders.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M3.1, US M3.2
  - **Acceptance:** M3.1.1, M3.2.1, M3.2.3
  - **Owner profile:** frontend
  - **Dependencies:** none
  - **Definition of done:** `src/lib/reminders.ts` y `todo.reminders` probados (filtrado, tope, plan, recorrido, fechas, rutas).
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/reminders.test.ts src/lib/todo-api.test.ts
  - **mockup_ref:** n/a

- [x] 3.2 Notificaciones locales y sincronización en segundo plano
  - **Change:** mobile-reminders
  - **Spec:** `openspec/changes/mobile-reminders/specs/mobile-reminders.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M3.2
  - **Acceptance:** M3.2.1, M3.2.2, M3.2.3, M3.2.4, M3.2.5, M3.2.6
  - **Owner profile:** frontend
  - **Dependencies:** 3.1
  - **Definition of done:** `src/notifications.ts` programa y cancela por diferencia, canal propio, tarea en segundo plano, limpieza al cerrar sesión y apertura de la tarea al pulsar.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm lint
  - **mockup_ref:** n/a

- [x] 3.3 Recordatorio en el detalle de la tarea
  - **Change:** mobile-reminders
  - **Spec:** `openspec/changes/mobile-reminders/specs/mobile-reminders.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M3.1
  - **Acceptance:** M3.1.1, M3.1.2, M3.1.3, M3.1.4
  - **Owner profile:** frontend
  - **Dependencies:** 3.1
  - **Definition of done:** `src/ui/reminder.tsx` con selectores nativos, estado del recordatorio, aviso sin permiso e insignia en la fila.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a

- [x] 3.4 Permisos y APK
  - **Change:** mobile-reminders
  - **Spec:** `openspec/changes/mobile-reminders/specs/mobile-reminders.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M3.2
  - **Acceptance:** M3.2.2
  - **Owner profile:** fullstack
  - **Dependencies:** 3.2
  - **Definition of done:** `app.config.ts` con los plugins y permisos mínimos (sin alarmas exactas); el APK compila y su manifiesto lo confirma.
  - **Verification gate:** cmd:bash scripts/build-apk.sh
  - **mockup_ref:** n/a
