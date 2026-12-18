# mobile-reminders

**Objetivo:** que el teléfono avise de los recordatorios de las tareas con notificaciones locales, sin Firebase ni
servicios de terceros. Usa los recordatorios que ya guarda la API (los mismos que la web envía por Web Push).

Fase 3 de 4 del plan móvil.

## User Stories

- **US M3.1 — Poner un recordatorio** (Usuario)
  1. Dado el detalle de una tarea pendiente, cuando elige día y hora futuros, entonces se guarda con
     `PUT /tasks/:id/reminder` (con la zona horaria del teléfono) y se muestra «Te avisaré el …».
  2. Dado una fecha pasada, entonces se rechaza con un mensaje.
  3. Dado un recordatorio pendiente, cuando lo cambia o lo quita, entonces se guarda en el servidor.
  4. Dado una tarea completada, entonces no ofrece recordatorio.
- **US M3.2 — Recibir el aviso** (Usuario)
  1. Dado un recordatorio pendiente y futuro (puesto desde el teléfono o la web), cuando la app sincroniza, entonces
     programa una notificación local a esa hora con el título de la tarea y su lista.
  2. La app sincroniza al iniciar sesión, al volver al primer plano, tras cambiar una tarea y en segundo plano
     (cada ~1 h, cuando Android lo permite); sobrevive a reinicios del teléfono.
  3. Dado que la tarea se completa, se borra o su recordatorio cambia, entonces la notificación se cancela o se
     reprograma.
  4. Dado que pulsa la notificación, entonces la app abre esa tarea.
  5. Dado que las notificaciones están desactivadas, entonces el recordatorio se guarda igual y la app ofrece abrir
     los ajustes.
  6. Al cerrar sesión o cambiar de servidor se cancelan todas las notificaciones de la app.

Fuera de alcance: recordatorios relativos, posponer y alarmas exactas (Android puede retrasar unos minutos).
