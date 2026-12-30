# Tasks: filtro-asignacion

- [x] 1.1 Regla compartida
  - **Acceptance:** C1
  - **Verification gate:** cmd:pnpm exec vitest run --project shared
- [x] 1.2 Web: selector en las listas compartidas
  - **Acceptance:** C1, C2, C3
  - **Verification gate:** cmd:pnpm exec vitest run --project web apps/web/src/features/sharing
- [x] 1.3 App: botones sobre las tareas (se comprueba en teléfono)
  - **Acceptance:** C1, C2
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck
