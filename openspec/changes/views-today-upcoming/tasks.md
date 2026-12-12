# Tasks: views-today-upcoming

- [x] 1.1 API: Entrada
  - **Change:** views-today-upcoming
  - **Spec:** `openspec/changes/views-today-upcoming/specs/views-today-upcoming.md`
  - **Spec wave slice:** n/a
  - **Stories:** US V1
  - **Acceptance:** V1.1
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** Migración 0007 con índice único parcial y backfill; reglas en el servicio; reparación en `GET /lists`; registro crea la Entrada.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/views.test.ts
  - **mockup_ref:** n/a

- [x] 1.2 API: vistas Hoy, Próximas y Completadas
  - **Change:** views-today-upcoming
  - **Spec:** `openspec/changes/views-today-upcoming/specs/views-today-upcoming.md`
  - **Spec wave slice:** n/a
  - **Stories:** US V2, US V3
  - **Acceptance:** V2.1, V2.2, V3.1
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** `GET /views/:kind` con filtros, orden, paginación y validación.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/views.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: vistas, Entrada y procesamiento
  - **Change:** views-today-upcoming
  - **Spec:** `openspec/changes/views-today-upcoming/specs/views-today-upcoming.md`
  - **Spec wave slice:** n/a
  - **Stories:** US V1, US V2, US V3
  - **Acceptance:** V1.1, V1.2, V2.1, V2.2, V3.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Enlaces de vistas, `ViewPanel`, Entrada primero sin borrar, `ProcessInbox`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/views
  - **mockup_ref:** n/a

- [x] 1.4 Android: vistas, Entrada y procesamiento
  - **Change:** views-today-upcoming
  - **Spec:** `openspec/changes/views-today-upcoming/specs/views-today-upcoming.md`
  - **Spec wave slice:** n/a
  - **Stories:** US V1, US V2, US V3
  - **Acceptance:** V1.1, V1.2, V2.1, V2.2, V3.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Filas de vistas, pantalla `view/[kind]`, pantalla `process`, menú sin borrar/archivar para la Entrada.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project mobile src/lib/views.test.ts && corepack pnpm --filter @todo/mobile typecheck
  - **mockup_ref:** n/a
