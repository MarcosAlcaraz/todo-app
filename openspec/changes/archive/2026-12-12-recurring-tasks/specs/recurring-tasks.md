# Spec: recurring-tasks (change recurring-tasks)

## Requirement: regla de repetición
- `PATCH /tasks/:id` y `POST /lists/:id/tasks` aceptan `recurrence`: `null` u objeto `{ unit, interval?, weekdays? }`
  con `unit` en `day|week|month|year`, `interval` entero 1–365 (1 por defecto) y `weekdays` días ISO 1–7 distintos
  (solo `week`). Otro valor: `422`.
- Sin fecha (enviada o guardada): `422`. `dueDate: null` borra también la regla.
- Toda tarea incluye `recurrence` (`null` si no se repite), con los días ordenados.

## Requirement: siguiente ocurrencia
- Completar una tarea pendiente con regla crea una tarea nueva al final de su lista con: mismo título, notas,
  estrella, prioridad, regla, etiquetas y subtareas (pendientes); `dueDate` = `nextOccurrence`; misma hora;
  `startDate` y recordatorio corridos los mismos días (recordatorio pendiente, misma hora local de su zona).
- Volver a completar una ya completada no crea otra.
- Reabrirla borra la siguiente si sigue pendiente.
