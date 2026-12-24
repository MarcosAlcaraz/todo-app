# Tasks: custom-accent

- [x] 1.1 Shared: color propio, tonos legibles por modo, paleta
  - **Acceptance:** C1
  - **Verification gate:** cmd:pnpm exec vitest run --project shared packages/shared/test/brand.test.ts

- [x] 2.1 API: `users.accent` (migración 0014) en `/me/preferences`
  - **Acceptance:** C2
  - **Verification gate:** cmd:pnpm exec vitest run --project api apps/api/test/reminders-plus.test.ts

- [x] 3.1 Web: selector con paleta, selector nativo y `#rrggbb`; sincronización con la cuenta
  - **Acceptance:** C3, C4
  - **Verification gate:** cmd:pnpm exec vitest run --project web apps/web/src/App.test.tsx

- [x] 4.1 App: «Más colores…» con paleta y `#rrggbb`; sincronización al abrir y al volver; versión 0.17.0
  - **Acceptance:** C3 (se comprueba en teléfono)
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck && pnpm --filter @todo/mobile lint
