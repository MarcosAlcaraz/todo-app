# task-detail-modal

**Objetivo:** al tocar una tarea, su detalle (título, notas, fechas, recordatorio, etiquetas, subtareas, mover,
borrar, «Enfocarme en esta tarea») se abre en una **modal** bonita, elegante y minimalista, con el fondo borroso,
en lugar de desplegarse debajo de la fila. Estilo Apple con `@ds/ui`.

## User Stories

- **US M1 — Detalle en modal** (Usuario)
  1. Al tocar el título de una tarea se abre una modal centrada (en móvil, hoja desde abajo) con todo el detalle
     que hoy aparece bajo la fila; la lista ya no se despliega.
  2. El fondo queda borroso y atenuado; la modal entra y sale con una animación suave (sin animación si el sistema
     pide menos movimiento).
  3. Se cierra con «Listo»/✕, con Escape o tocando el fondo; el foco queda atrapado dentro mientras está abierta y
     vuelve a la fila al cerrar.
  4. Un enlace `?task=<id>` (notificación) sigue abriendo esa tarea, ahora en la modal.
- **US M2 — En todas las vistas** (Usuario)
  1. Igual en listas, Hoy, Próximas, Destacadas, búsqueda y en el panel de tareas del Pomodoro.

Fuera de alcance: cambiar qué campos tiene el detalle; la app Android.
