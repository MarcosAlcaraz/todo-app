# task-scheduling

**Objetivo:** planificar tareas con fecha (y hora opcional), fecha de inicio, «Algún día» y prioridad p1–p4, en la
API, la web y la app Android. Inspirado en las funciones de OpenTodo (fechas, inicio, prioridades); implementación
propia.

## User Stories

- **US S1 — Fecha y hora** (Usuario)
  1. Dado una tarea, cuando le pongo fecha (y opcionalmente hora), entonces se guarda y la fila muestra «Hoy»,
     «Mañana», el día de la semana o la fecha, en rojo si ya pasó y la tarea sigue pendiente.
  2. Dado una hora sin fecha, entonces la API la rechaza (`invalid_input`).
  3. Puedo quitar la fecha (y con ella la hora).
- **US S2 — Inicio y Algún día** (Usuario)
  1. Dado una fecha de inicio futura, entonces la tarea queda «en espera» hasta ese día (las vistas Hoy/Próximas la
     respetan) y la fila muestra «Desde <fecha>».
  2. Dado «Algún día», entonces la tarea sale de Hoy y Próximas aunque tenga fecha; se puede desmarcar.
- **US S3 — Prioridad** (Usuario)
  1. Dado una tarea, cuando elijo p1 (urgente) a p4 (baja) o ninguna, entonces se guarda y la fila muestra una marca
     de color por prioridad.
  2. Una lista puede agruparse también por **prioridad** o por **fecha** (Vencidas, Hoy, Mañana, Próximos 7 días,
     Más adelante, Sin fecha), además de libre, etiqueta y estrella.

Fuera de alcance: zonas horarias por tarea (las fechas son locales, «flotantes»), alta en lenguaje natural.
