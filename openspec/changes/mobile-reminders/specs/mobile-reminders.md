# Spec: mobile-reminders (change mobile-reminders)

Cubre US M3.1 y M3.2. Decisiones: `design.md`.

## Requirement: poner, cambiar y quitar
- `PUT /api/v1/tasks/:id/reminder` con `{ remindAt (ISO UTC), timeZone (IANA del teléfono) }`; `DELETE` para quitar.
- Fecha y hora con los selectores nativos; una fecha no futura se rechaza en la app; `invalid_reminder` y
  `task_completed` tienen texto propio.

## Requirement: sincronización con notificaciones locales
- Se programan los recordatorios `pending`, futuros, de tareas no completadas (máximo 64, los más próximos), con
  identificador `reminder:<taskId>`, título = tarea y cuerpo = lista, en el canal `reminders`.
- Lo programado que ya no corresponde (borrado, completado, otra hora u otro título) se cancela o se reprograma.
- Momentos: inicio de sesión, vuelta al primer plano, tras cambios en una tarea y tarea en segundo plano (≥ 60 min).
- Sin permiso de notificaciones no se programa nada; la pantalla lo avisa y ofrece abrir los ajustes.
- Cerrar sesión, cambiar de servidor o sesión caducada cancelan todo lo programado y la tarea en segundo plano.
- Pulsar una notificación abre `task/<id>`.
