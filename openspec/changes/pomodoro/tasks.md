# Tasks: pomodoro

- [x] 1.1 Compartido: lógica del Pomodoro
  - **Change:** pomodoro
  - **Spec:** `openspec/changes/pomodoro/specs/pomodoro.md`
  - **Spec wave slice:** n/a
  - **Stories:** US P3, US P4, US P6
  - **Acceptance:** P3.1, P3.2, P4.1, P4.2, P4.3
  - **Owner profile:** fullstack
  - **Dependencies:** none
  - **Definition of done:** plan, estado, `advance` (encadena fases), `progress`, `parsePomodoro`,
    `MAX_FOCUS_MINUTES = 480`, con pruebas.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project shared
  - **mockup_ref:** n/a

- [x] 1.2 API: sesiones de hasta 8 horas
  - **Change:** pomodoro
  - **Spec:** `openspec/changes/pomodoro/specs/pomodoro.md`
  - **Spec wave slice:** n/a
  - **Stories:** US P6
  - **Acceptance:** P6.1
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** migración nueva con check 1–480, validación y tests de API.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project api test/focus.test.ts
  - **mockup_ref:** n/a

- [x] 1.3 Web: vista Pomodoro (aro, configuración, controles)
  - **Change:** pomodoro
  - **Spec:** `openspec/changes/pomodoro/specs/pomodoro.md`
  - **Spec wave slice:** n/a
  - **Stories:** US P1, US P2, US P3, US P4, US P6
  - **Acceptance:** P1.1, P2.1, P3.1, P3.2, P3.3, P4.1, P4.2, P4.3, P6.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.1, 1.2, ui-design-system
  - **Definition of done:** `PomodoroPage` en `/focus` reemplaza `FocusPage`; `PomodoroRing`; i18n es/en; tests.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/pomodoro && corepack pnpm lint
  - **mockup_ref:** http://localhost:5199/

- [x] 1.4 Web: panel de tareas y objetivos de la sesión
  - **Change:** pomodoro
  - **Spec:** `openspec/changes/pomodoro/specs/pomodoro.md`
  - **Spec wave slice:** n/a
  - **Stories:** US P5
  - **Acceptance:** P5.1, P5.2, P5.3
  - **Owner profile:** frontend
  - **Dependencies:** 1.3, task-detail-modal
  - **Definition of done:** botón circular +/−, listas y tareas, objetivos, «Solo objetivos», contador; tests;
    revisado en claro, oscuro y 390 px.
  - **Verification gate:** cmd:corepack pnpm exec vitest run --project web src/features/pomodoro && corepack pnpm lint
  - **mockup_ref:** http://localhost:5199/
