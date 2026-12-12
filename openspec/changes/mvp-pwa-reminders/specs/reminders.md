# Spec — recordatorios con notificaciones Web Push

## Requirement: permiso de notificaciones en contexto (US 60.3)
- WHEN un usuario sin permiso concedido pone su primer recordatorio THEN la app pide el permiso del navegador en
  ese momento y no antes (AC-60.3.1).

## Requirement: suscripción Web Push (US 60.3)
- WHEN el permiso está concedido y el usuario pone un recordatorio THEN el navegador queda suscrito a Web Push y
  la suscripción se guarda con `POST /api/v1/push/subscriptions` (AC-60.3.2).
- Un `endpoint` repetido se reasigna al usuario actual; más de 10 suscripciones por usuario ⇒ 422; un `endpoint`
  que no es `https:` ⇒ 422.

## Requirement: envío por el programador (US 60.3)
- WHEN un recordatorio vence y el usuario tiene suscripción activa y corre el programador THEN envía una
  notificación Web Push firmada con VAPID con el título de la tarea y marca el recordatorio `sent` (AC-60.3.3).
- Se envía a todas las suscripciones del usuario; los vencidos hace más de 24 h pasan a `missed` sin enviarse.

## Requirement: suscripciones expiradas (US 60.3)
- WHEN el servicio push responde 404 o 410 al enviar THEN la suscripción se borra y no se reintenta (AC-60.3.4).

## Requirement: cancelación (US 60.3)
- WHEN el usuario completa o borra una tarea con recordatorio THEN el recordatorio se cancela y el programador
  no envía nada por él (AC-60.3.5).

## Requirement: un recordatorio por tarea y aislamiento
- Cada tarea tiene como máximo un recordatorio (D-006); poner otro lo reemplaza. Tarea ajena o inexistente ⇒ 404.
  Sin claves VAPID la API arranca con Web Push desactivado.
