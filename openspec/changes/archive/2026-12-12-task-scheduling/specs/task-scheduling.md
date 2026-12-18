# Spec: task-scheduling (change task-scheduling)

## Requirement: campos de planificación
- `PATCH /api/v1/tasks/:id` acepta `dueDate` (`YYYY-MM-DD` válido o null), `dueTime` (`HH:MM` 00:00–23:59 o null;
  exige fecha), `startDate` (fecha o null), `someday` (boolean) y `priority` (entero 0–4). Fuera de eso:
  `422 invalid_input`.
- `dueDate: null` borra también `dueTime`.
- `POST /lists/:id/tasks` acepta los mismos campos opcionales.
- Todas las respuestas de tarea incluyen los cinco campos.

## Requirement: agrupación
- `PATCH /lists/:id { viewMode }` acepta `priority` y `due`.
- `priority`: grupos p1, p2, p3, p4 y «Sin prioridad», en ese orden, sin grupos vacíos.
- `due`: Vencidas, Hoy, Mañana, Próximos 7 días, Más adelante, Sin fecha (relativo al día del dispositivo), sin grupos
  vacíos; dentro de cada grupo por fecha, hora y luego orden de la lista.
