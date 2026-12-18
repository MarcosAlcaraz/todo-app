# mvp-pwa-reminders

**Objetivo:** PWA instalable con modo sin conexión básico y recordatorios con notificaciones Web Push enviadas por un programador en la API.

## User Stories

- **US 60.2 — PWA instalable** (Front-end Developer)
  1. Dado la web servida, cuando se pide `/manifest.webmanifest`, entonces responde con nombre, íconos de 192 y 512 px, `display: standalone` y `start_url`.
  2. Dado la web cargada una vez, cuando el navegador queda sin conexión y se recarga, entonces la app abre su pantalla con el aviso de sin conexión en lugar del error del navegador.
- **US 60.3 — Recordatorios con notificaciones** (Full-Stack Developer)
  1. Dado un usuario sin permiso de notificaciones concedido, cuando pone su primer recordatorio, entonces la app pide el permiso del navegador en ese momento y no antes.
  2. Dado el permiso concedido, cuando pone un recordatorio, entonces el navegador queda suscrito a Web Push y la suscripción se guarda en `POST /api/v1/push/subscriptions`.
  3. Dado un recordatorio vencido con suscripción activa, cuando corre el programador de la API, entonces envía una notificación Web Push firmada con VAPID con el título de la tarea y marca el recordatorio como enviado.
  4. Dado una suscripción que el servicio push responde como expirada (404 o 410), cuando el programador intenta enviar, entonces la suscripción se borra y no se reintenta.
  5. Dado una tarea con recordatorio, cuando el usuario completa o borra la tarea, entonces el recordatorio se cancela.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 08).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
