# Design: task-detail-modal

## Hoy

`apps/web/src/features/tasks/TasksPanel.tsx`: el botón `.task-title` alterna `editingId` y, si coincide, renderiza
`<TaskDetail …/>` dentro de la fila (`aria-expanded`). `?task=<id>` fija `linkedId` (D-017). Otras vistas
(`features/views/ViewPanel.tsx`, búsqueda) reutilizan el mismo patrón o el mismo `TaskDetail`: revisarlas todas.

## Cambio

- Nuevo `features/tasks/TaskModal.tsx` (+ `TaskModal.css` solo con tokens `--ds-*`), que envuelve `TaskDetail` sin
  cambiar sus props. Se renderiza **una vez por panel**, fuera de la lista (portal a `document.body`), con la tarea
  cuyo id está en `editingId`.
- Base: `Sheet` de `@ds/ui` si cubre centrado en escritorio + hoja en ≤ 600 px, foco atrapado y Escape; si no,
  construir con las clases `ds-*` de overlays y anotarlo como candidato a componente del sistema
  («Modal»/«Dialog»).
- Fondo: capa a pantalla completa con `backdrop-filter: blur(var(--ds-…))` y atenuación con token de material
  (`--ds-material-*`/`--ds-color-overlay`, el que exista); clic en la capa cierra. Panel: material del sistema,
  radio grande, sombra del sistema, ancho máx. ~560 px, alto máx. 85 vh con scroll interno.
- Movimiento: entrada escala 0.96→1 + opacidad con `--ds-ease-spring` / `--ds-duration-*`; respeta
  `prefers-reduced-motion`.
- Accesibilidad: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` = título de la tarea; botón de la fila con
  `aria-haspopup="dialog"` en vez de `aria-expanded`; foco devuelto al botón de la fila al cerrar.
- Un solo botón `filled` por vista: «Listo» es `plain`/`tinted`; borrar usa `destructive`.

## Pruebas

Actualizar los tests que buscan el detalle bajo la fila (`tasks.test.tsx`, `subtasks.test.tsx`, `tags.test.tsx`,
`reminders.test.tsx`, `schedule.test.tsx`, `move.test.tsx`, `views.test.tsx`…) para buscarlo dentro del `dialog`.

## Decisiones de implementación

- **Modal propia, no `Sheet`**: `Sheet` de `@ds/ui` usa `<dialog>` nativo (jsdom no tiene `showModal`), corta en
  700 px, no pone `aria-modal` ni desenfoca el fondo. `TaskModal` es un portal con capa `--ds-color-scrim` +
  `blur(var(--ds-material-blur-radius))`, panel `--ds-color-bg-elevated` / `--ds-radius-xl` / `--ds-shadow-xl`,
  foco atrapado a mano (Tab/Shift+Tab), el resto del `body` con `inert` y `overflow: hidden`, y foco devuelto al
  elemento que la abrió. **Candidato al design system: «Modal»** (diálogo centrado + hoja en ≤ 600 px con fondo
  desenfocado).
- `TaskDetail` (y sus secciones) se movió sin cambiar props a `features/tasks/TaskDetail.tsx`; `byPosition`/
  `mergeById` a `order.ts`. `useTaskModal` reutiliza la modal en pantallas con tareas de varias listas (vistas y
  Pomodoro).
- Botones del formulario con `Button` de `@ds/ui`: «Guardar» `filled` (el único), «Borrar tarea» `tinted`
  `destructive` y «Listo» `plain` (clave i18n nueva `tasks.done`); el ✕ del encabezado usa `tasks.close`.
- La salida anima `opacity`/`scale` (hoja: `translateY`) y llama a `onClose` en `animationend` (con respaldo de
  600 ms); con `prefers-reduced-motion: reduce` o sin `matchMedia` cierra al instante. Guardar, mover y borrar
  cierran sin animación de salida.
- **Vistas**: «Hoy», «Próximas» y «Completadas» abren la modal en su sitio (antes navegaban a la lista con
  `?task=`). No existe una vista «Destacadas» (destacar es una agrupación de la lista, cubierta por `TasksPanel`) y
  la búsqueda es la de la lista (también `TasksPanel`).
- Orden de CSS: `main.tsx` importa los estilos globales antes que `App`, para que el CSS de cada feature gane los
  empates; `ds-bridge.css` va al final y repone los colores de `.ds-button[type='submit']`, que el
  `button[type='submit']` legado pisaba.
