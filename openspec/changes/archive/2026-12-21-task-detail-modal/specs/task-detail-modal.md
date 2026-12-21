# Spec: task-detail-modal (change task-detail-modal)

## Requirement: abrir y cerrar
- Tocar el título de una tarea abre un `dialog` (`aria-modal="true"`) nombrado con el título de la tarea; no se
  renderiza ningún detalle dentro de la fila.
- Escape, el botón de cerrar o un clic en el fondo cierran la modal; el foco vuelve al botón de la tarea.
- Con la modal abierta, Tab no sale de ella.
- `?task=<id>` abre la modal de esa tarea cuando carga, una sola vez (comportamiento D-017 intacto).

## Requirement: contenido
- La modal contiene exactamente las secciones que hoy tiene `TaskDetail` y todas siguen funcionando (guardar
  título/notas, fechas, recordatorio, etiquetas, subtareas, mover, borrar, enfocarse).

## Requirement: estilo
- Fondo con desenfoque y atenuación; panel con material, radio y sombra del sistema; en ≤ 600 px se muestra como
  hoja desde abajo.
- CSS solo con tokens `--ds-*` (stylelint del sistema sin errores); sin animación con
  `prefers-reduced-motion: reduce`.

## Requirement: vistas
- Mismo comportamiento en listas, Hoy, Próximas, Destacadas, búsqueda y el panel de tareas del Pomodoro.
