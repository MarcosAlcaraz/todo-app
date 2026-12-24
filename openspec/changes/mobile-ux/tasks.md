# Tasks: mobile-ux

- [x] 1.1 Hora en 12/24 h según el sistema (app + `formatDue` en shared)
  - **Acceptance:** U1
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile --project shared

- [x] 2.1 Campos informativos (`TextField`) en todas las pantallas
  - **Acceptance:** U5
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck && pnpm --filter @todo/mobile lint

- [x] 3.1 Alta rápida con chips y fechas en el texto
  - **Acceptance:** U2
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile apps/mobile/src/lib/quick-add.test.ts

- [x] 4.1 Inicio con tarjetas, secciones y ⋮; avatar de cuenta
  - **Acceptance:** U4

- [x] 5.1 Gestos en filas, casilla animada, estrella discreta, «Deshacer» 8 s
  - **Acceptance:** U3
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile apps/mobile/src/lib/swipe.test.ts

- [x] 6.1 Detalle de tarea compacto con menú ⋮; búsqueda plegable; «Agrupar por…»; pantallas vacías
  - **Acceptance:** U4

- [x] 7.1 Bienvenida y versión 0.16.0
  - **Acceptance:** U6 (se comprueba en teléfono, igual que U1, U3 y U4)
  - **Verification gate:** cmd:expo export --platform android

- [x] 8.1 Ajustes 0.16.1: sin borde de color en filas, alta rápida más simple en una fila, enlace a GitHub
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck && pnpm --filter @todo/mobile lint
