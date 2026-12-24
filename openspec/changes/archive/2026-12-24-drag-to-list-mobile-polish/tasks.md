# Tasks: drag-to-list-mobile-polish

- [x] 1.1 Web: arrastrar tareas a otra lista de la barra lateral
  - **Acceptance:** D1, D2
  - **Verification gate:** cmd:pnpm exec vitest run --project web && playwright:e2e/web/drag-to-list.spec.ts

- [x] 2.1 App: nombre e icono en el header
  - **Acceptance:** M1
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile && pnpm --filter @todo/mobile typecheck

- [x] 2.2 App: campo visible con el teclado abierto; versión 0.15.0
  - **Acceptance:** M2 (se comprueba en teléfono)
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile && pnpm --filter @todo/mobile typecheck
