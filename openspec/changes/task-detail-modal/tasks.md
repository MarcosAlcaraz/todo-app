# Tasks: task-detail-modal

- [x] 1.1 Web: modal de detalle de tarea
  - **Change:** task-detail-modal
  - **Spec:** `openspec/changes/task-detail-modal/specs/task-detail-modal.md`
  - **Spec wave slice:** n/a
  - **Stories:** US M1, US M2
  - **Acceptance:** M1.1, M1.2, M1.3, M1.4, M2.1
  - **Owner profile:** frontend
  - **Dependencies:** ui-design-system
  - **Definition of done:** `TaskModal.tsx` + `TaskModal.css`; `TasksPanel` y demás vistas abren la modal en vez del
    detalle en línea; tests actualizados; revisado en claro, oscuro y a 390 px.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/tasks src/features/views && corepack pnpm lint
  - **mockup_ref:** http://localhost:5199/
