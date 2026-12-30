# Tasks: mobile-subtareas-arrastre

- [x] 1.1 Compartido: reglas de destino, clave provisional y pérdida de datos; la web las usa desde ahí
  - **Acceptance:** C2
  - **Verification gate:** cmd:pnpm exec vitest run --project shared --project web apps/web/src/features/tasks packages/shared
- [x] 1.2 App: llamadas `ofList`, `move`, `nest`, `subtasks.move` y `promote`
  - **Acceptance:** C2
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile src/lib/todo-api.test.ts
- [x] 1.3 App: filas, fila bajo el dedo, bordes y destinos accesibles (lógica pura)
  - **Acceptance:** C1, C2, C5
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile src/lib/task-rows.test.ts
- [x] 2.1 App: subtareas en la lista y «Mostrar subtareas»
  - **Acceptance:** C1
  - **Verification gate:** cmd:pnpm --filter @todo/mobile typecheck
- [x] 2.2 App: arrastre en dos niveles, confirmación y acciones accesibles
  - **Acceptance:** C2, C3, C5
  - **Verification gate:** cmd:pnpm exec vitest run --project mobile src/ui/row-drag-controller.test.ts
- [ ] 3.1 Prueba en teléfono
  - **Acceptance:** C1, C2, C3, C4, C5
  - **Verification gate:** manual: lista larga, filas de varias líneas, bordes, deslizar, recargar, TalkBack
