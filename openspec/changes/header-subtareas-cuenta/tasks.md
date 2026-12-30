# Tasks: header-subtareas-cuenta

- [x] 1.1 API: subtareas de una lista, anidar, mover y sacar
  - **Acceptance:** C3
  - **Verification gate:** cmd:pnpm exec vitest run --project api apps/api/test/subtask-levels.test.ts
- [x] 1.2 API: cambio de usuario
  - **Acceptance:** C5
  - **Verification gate:** cmd:pnpm exec vitest run --project api apps/api/test/auth-password.test.ts
- [x] 2.1 Web: menú del header, menú contextual de listas y botones de la modal
  - **Acceptance:** C1, C2
  - **Verification gate:** cmd:pnpm exec vitest run --project web
- [x] 2.2 Web: subtareas en la lista y arrastre en dos niveles
  - **Acceptance:** C3, C4
  - **Verification gate:** cmd:pnpm exec vitest run --project web apps/web/src/features/tasks
- [x] 3.1 Web y app: datos de la cuenta
  - **Acceptance:** C5 (en la app se comprueba en teléfono)
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck
