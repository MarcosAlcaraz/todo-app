# Tasks: task-scheduling

- [x] 1.1 Contrato y utilidades de fecha compartidas
  - **Change:** task-scheduling
  - **Spec:** `openspec/changes/task-scheduling/specs/task-scheduling.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2, US S3
  - **Acceptance:** S1.1, S1.2, S3.2
  - **Owner profile:** fullstack
  - **Dependencies:** none
  - **Definition of done:** `TaskDto` y peticiones con `dueDate`, `dueTime`, `startDate`, `someday`, `priority`; `dates.ts` (validar, sumar días, cubetas, formato) y `grouping.ts` (libre, etiqueta, estrella, prioridad, fecha) probados.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project shared
  - **mockup_ref:** n/a

- [x] 1.2 API: columnas, migración y validación
  - **Change:** task-scheduling
  - **Spec:** `openspec/changes/task-scheduling/specs/task-scheduling.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2, US S3
  - **Acceptance:** S1.1, S1.2, S1.3, S2.1, S2.2, S3.1, S3.2
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** Migración 0005 con columnas, CHECKs e índice; `PATCH`/`POST` validan y devuelven los campos; borrar fecha borra hora; `viewMode` acepta `priority` y `due`.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/task-scheduling.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: planificación en el detalle, chips y agrupación
  - **Change:** task-scheduling
  - **Spec:** `openspec/changes/task-scheduling/specs/task-scheduling.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2, US S3
  - **Acceptance:** S1.1, S2.1, S2.2, S3.1, S3.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Sección Planificación (fecha, hora, inicio, prioridad, algún día), chips en la fila (vencida en rojo) y agrupar por prioridad o fecha; pruebas.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/tasks/schedule.test.tsx
  - **mockup_ref:** n/a

- [x] 1.4 Android: planificación
  - **Change:** task-scheduling
  - **Spec:** `openspec/changes/task-scheduling/specs/task-scheduling.md`
  - **Spec wave slice:** n/a
  - **Stories:** US S1, US S2, US S3
  - **Acceptance:** S1.1, S2.1, S2.2, S3.1, S3.2
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2
  - **Definition of done:** Editor con selectores nativos y chips de prioridad, textos en la fila y agrupación compartida.
  - **Verification gate:** cmd:corepack pnpm --filter @todo/mobile typecheck && corepack pnpm --filter @todo/mobile export:android
  - **mockup_ref:** n/a
