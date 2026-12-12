# views-today-upcoming

**Objetivo:** una Entrada para capturar rápido y procesarla, y vistas que cruzan listas: Hoy, Próximas y
Completadas. En la API, la web y la app Android. Inspirado en OpenTodo (#18, #22, #23); implementación propia.

## User Stories

- **US V1 — Entrada** (Usuario)
  1. Cada cuenta tiene una lista Entrada (la primera; en cuentas existentes, la primera lista activa), marcada con 📥
     y siempre arriba. No se puede borrar, archivar ni anidar (`422 invalid_input`), pero sí renombrar.
  2. Cuando hay tareas pendientes en la Entrada, «Procesar entrada» las recorre de una en una: Hoy, Mañana, Próxima
     semana, Algún día, prioridad, mover a otra lista, completar, borrar o saltar. Al terminar, un mensaje lo dice.
- **US V2 — Hoy y Próximas** (Usuario)
  1. Hoy: tareas pendientes de todas las listas activas con fecha de hoy o vencida, ya empezadas y no «Algún día»;
     primero Vencidas, luego Hoy, por fecha, hora y prioridad.
  2. Próximas: las de los 7 días siguientes, agrupadas por día.
- **US V3 — Completadas** (Usuario)
  1. Completadas: las tareas hechas de todas las listas, la más reciente primero, de 50 en 50 con «Cargar más».

En todas las vistas cada fila muestra su lista, se puede completar (con Deshacer) y abrir el detalle.

Fuera de alcance: «asignadas a mí» (no hay listas compartidas), vistas personalizadas.
