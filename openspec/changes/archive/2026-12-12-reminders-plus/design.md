# Design: reminders-plus

## Datos

Migración 0009:

- `reminders.before_due_minutes integer NULL` (0–10080, `CHECK`): nulo = hora fija; si no, minutos antes del
  vencimiento.
- `users.default_reminder_minutes integer NULL` (0–10080) y `users.time_zone text NULL`.

## API

- `PUT /tasks/:id/reminder` acepta `{ beforeDue, timeZone }` además de `{ remindAt, timeZone }`. Con `beforeDue` la
  tarea debe tener fecha; el instante es la hora de pared `due_date due_time` (09:00 sin hora, `DEFAULT_DUE_TIME`) en
  `timeZone` menos los minutos (`wallTimeToInstant`). Debe quedar en el futuro.
- `POST /tasks/:id/reminder/snooze { minutes 1..1440, timeZone? }`: hora fija `now + minutes`, pendiente.
- `GET/PATCH /me/preferences { defaultReminderMinutes, timeZone }`; un valor por defecto exige zona.
- `relative.afterDueChange` corre tras crear una tarea con fecha y tras cambiar `dueDate`/`dueTime`:
  recalcula un relativo (pendiente o perdido → pendiente si queda en el futuro, perdido si no), lo borra si la fecha
  se quita y pone el por defecto si la tarea acaba de recibir fecha, no tiene recordatorio, no está completada y el
  instante es futuro.
- Repetición (`spawnNext`): un relativo se recalcula con la nueva fecha; uno fijo se desplaza los mismos días.
- `TaskDto.reminder.beforeDue` en todas las respuestas.

## Clientes

- **Web:** botones de desplazamiento en `ReminderSection` (marcan el elegido); la notificación push lleva la acción
  `snooze` y el service worker llama al endpoint con la cookie de sesión; página `/settings` con el recordatorio por
  defecto, el contador y el enlace a cambiar contraseña; `navigator.setAppBadge` con la vista Hoy tras cambios.
- **Android:** chips en `ReminderSection`; categoría de notificación `reminder` con el botón «Posponer 10 min» (sin
  abrir la app): reprograma la local y llama al servidor; ajustes en Cuenta (`ReminderSettings`);
  `setBadgeCountAsync(todayCount)` en cada sincronización, con interruptor guardado en el dispositivo.
