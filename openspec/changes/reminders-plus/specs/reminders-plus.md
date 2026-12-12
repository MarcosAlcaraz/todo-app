# Spec: reminders-plus (change reminders-plus)

## Requirement: recordatorio relativo
- `PUT /tasks/:id/reminder { beforeDue: M, timeZone: Z }` con `M` entero 0–10080 y tarea con fecha: recordatorio
  pendiente en `wall(due_date, due_time ?? 09:00, Z) − M min`, `beforeDue: M`. Sin fecha, `M` inválido o instante
  pasado: `422`.
- Al cambiar `dueDate`/`dueTime` se recalcula; fecha pasada → `missed`; fecha nula → sin recordatorio. Un
  recordatorio con `beforeDue: null` no cambia.
- La siguiente ocurrencia de una tarea repetida hereda `beforeDue` con el instante de su nueva fecha.

## Requirement: posponer
- `POST /tasks/:id/reminder/snooze { minutes: N }` con `N` entero 1–1440: recordatorio pendiente en `now + N`,
  `beforeDue: null`. Otro `N`: `422`; tarea completada: `409 task_completed`.
- Las notificaciones (push web y locales en Android) ofrecen «Posponer 10 min».

## Requirement: preferencias
- `GET /me/preferences` → `{ defaultReminderMinutes: null | M, timeZone: null | Z }`.
- `PATCH /me/preferences`: `defaultReminderMinutes` nulo o 0–10080, `timeZone` IANA; un valor por defecto sin zona
  guardada ni enviada: `422`.
- Con un valor por defecto, una tarea que recibe fecha (al crearla o editarla) y no tiene recordatorio recibe uno
  relativo con esos minutos, si el instante es futuro.

## Requirement: contador en el icono
- Android y la PWA (donde exista `setAppBadge`) muestran el número de tareas de la vista Hoy; apagado, se borra.
