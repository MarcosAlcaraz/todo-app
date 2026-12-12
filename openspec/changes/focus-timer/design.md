# Design: focus-timer

## Lógica compartida

`packages/shared/src/focus.ts`: el temporizador es un dato (`phase`, `minutes`, `runningSince`, `elapsedMs`,
`rounds`, `taskId`), no un intervalo: `remainingMs(timer, now)` lo calcula, así sobrevive a recargas y a que el
sistema congele la app. Funciones puras `start`, `pause`, `reset`, `next` (descanso corto o largo cada 4 rondas),
`focusedMinutes`, `formatClock`, `parseTimer` (valida lo guardado).

## Datos

Migración 0010: `focus_sessions (id, user_id → users cascade, task_id → tasks set null, minutes 1–240, day date,
ended_at)`, índice `(user_id, day)`. `day` es el día local del cliente, como las fechas de las tareas.

## API

- `POST /focus/sessions { minutes, day, taskId? }` → `201 { session }`. Tarea ajena o inexistente: `404`. Más de 200
  sesiones en un día: `422 quota_exceeded`.
- `GET /focus/stats?today=D` → `{ today: { minutes, sessions }, days: [7 × { day, minutes }], tasks: [≤5] }`, con los
  títulos descifrados (los ilegibles se omiten y se registran).

## Clientes

- **Web:** `/focus` (enlace en la barra lateral y desde el detalle de la tarea, `?task=`); estado en `localStorage`;
  título de la pestaña con la cuenta atrás; `showNotification` al terminar una fase si hay permiso.
- **Android:** pantalla `focus` (fila «Enfoque» en las listas y botón en el detalle de la tarea); estado en
  SecureStore; notificación local programada para el final de la fase en marcha (se cancela al pausar o reiniciar).
