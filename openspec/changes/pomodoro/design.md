# Design: pomodoro

## Base existente (change archivado `2026-12-12-focus-timer`)

- `packages/shared/src/focus.ts`: temporizador como dato (`phase`, `minutes`, `runningSince`, `elapsedMs`,
  `rounds`, `taskId`), funciones puras `start/pause/reset/next/remainingMs/formatClock/parseTimer`;
  `FOCUS_PRESETS = [15, 25, 45, 60]`, `MAX_FOCUS_MINUTES = 240`.
- API: `POST /focus/sessions { minutes 1–240, day, taskId? }`, `GET /focus/stats`; tabla `focus_sessions` con check
  `minutes 1–240` (migración 0010).
- Web: `apps/web/src/features/focus/FocusPage.tsx` en `/focus`, estado en `localStorage` (`todo.focus`).

## Lógica compartida

Extender `focus.ts` (o nuevo `pomodoro.ts` reutilizando sus primitivas), siempre puro y probado:

- `PomodoroPlan { focusMinutes 1–480, sessions 1–12, breakMinutes 0–60 }`, `validatePlan`, `DEFAULT_PLAN`
  `{25, 4, 5}`.
- `PomodoroState` = plan + temporizador actual + `session` (1…n) + `goalTaskIds: string[]` + `finished`.
- `advance(state, now)`: si la fase en marcha llegó a 0 pasa a la siguiente **ya en marcha** (`runningSince` = fin
  exacto de la anterior, para no perder tiempo con la pestaña dormida, encadenando varias si hace falta): enfoque →
  descanso (si `breakMinutes > 0` y no es la última) → enfoque siguiente; tras la última sesión, `finished`.
  Devuelve también los minutos de enfoque a registrar.
- `progress(state, now)` ∈ [0, 1] = restante / total de la fase, para el aro.
- `parsePomodoro` descarta estados guardados inválidos. Subir `MAX_FOCUS_MINUTES` a 480; los presets quedan como
  atajos opcionales.

## API y datos

- Migración nueva: check de `focus_sessions.minutes` a `1–480`; validación de `POST /focus/sessions` a 1–480. Tests
  de API actualizados (480 ok, 481 → `422`).
- Android consume la misma API; no se toca (sigue enviando ≤ 240).

## Web

- Reemplazar `FocusPage` por `features/pomodoro/PomodoroPage.tsx` en `/focus` (mantener `?task=` → esa tarea entra
  como objetivo). Etiqueta «Pomodoro» en barra lateral, detalle de tarea e i18n (`es`/`en`).
- **Aro** (`PomodoroRing.tsx` + CSS con tokens): SVG con pista gris (`--ds-color-fill-*`/`gray`) de trazo `s` y arco
  de trazo `s + 2–4 px` encima, `stroke-linecap: round`, empezando arriba. Al iniciar, el arco se dibuja de 0 a
  `progress` con `--ds-ease-spring` (`--ds-duration-slow`); después, `stroke-dashoffset` sigue `progress` cada
  segundo con transición lineal corta. Color del arco: **blanco** en tema oscuro; en tema claro el blanco no se ve
  sobre fondo claro, así que el aro va sobre una superficie oscura del sistema (material/tarjeta oscura) **o** usa el
  color de etiqueta principal — elegir la opción que respete los tokens (si falta un token «ring», anotarlo como
  candidato para el design system, no inventar colores). Base: `ProgressRing` de `@ds/ui` si permite estos grosores;
  si no, componente propio con tokens (candidato al sistema).
- **Configuración** bajo el aro (solo con el temporizador parado): `Stepper`s de `@ds/ui` para horas (0–8) y minutos
  (0–59, total 1–480), sesiones (1–12) y descanso (0–60). Guardada en `localStorage` (`todo.pomodoro.plan`).
- **Controles**: un único `Button` `filled` por estado: «Iniciar» / «Pausar» / «Reanudar»; secundarios `gray`/
  `plain`: «Reiniciar sesión», «Terminar». Iconos `lucide-react` (Play, Pause, RotateCcw, Square). Tecla espacio =
  iniciar/pausar.
- **Panel de tareas**: botón circular de 44 px con `Plus`/`Minus` (`aria-expanded`, `aria-controls`) bajo los
  controles. Al abrirse muestra un selector de lista (`SegmentedControl`/`Select`) y sus tareas pendientes
  reutilizando la fila de `TasksPanel` (completar, abrir modal de `task-detail-modal`), más un control «Objetivo»
  por tarea. Encabezado con `ProgressBar` «2 de 5». `SegmentedControl` «Todas / Solo objetivos»; en «Solo
  objetivos» se listan solo las elegidas (de cualquier lista) con más énfasis visual.
- Estado completo en `localStorage` (`todo.pomodoro`); título de la pestaña con la cuenta atrás; notificación por
  fase como hoy; `POST /focus/sessions` con los minutos devueltos por `advance` (y al terminar antes de tiempo, los
  transcurridos si ≥ 1).
- Estadísticas del día/semana de `FocusPage` se conservan debajo, en una `Card`.
- Revisión visual en claro, oscuro y 390 px; stylelint del sistema sin errores.
