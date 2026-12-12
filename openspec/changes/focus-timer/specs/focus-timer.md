# Spec: focus-timer (change focus-timer)

## Requirement: temporizador
- Duraciones de enfoque 15/25/45/60 min; descanso 5 min, 15 cada 4 rondas.
- `remainingMs` = `minutes·60000 − (elapsedMs + (now − runningSince))`, nunca negativo; pausar acumula `elapsedMs`.
- Al acabar una fase en marcha: si era de enfoque se registran sus minutos; pasa a la siguiente, parada.
- «Terminar ronda» registra los minutos transcurridos (al menos 1 si pasó tiempo) y pasa a la siguiente fase.
- Un estado guardado inválido se descarta (`parseTimer` → null).

## Requirement: sesiones
- `POST /focus/sessions`: `minutes` entero 1–240, `day` `YYYY-MM-DD`, `taskId` uuid propio u omitido; si no, `422`
  (o `404` para una tarea ajena). Sin sesión: `401`.
- `GET /focus/stats?today=D`: suma por día de `D−6` a `D`, total de hoy y hasta 5 tareas por minutos; solo del
  usuario. `today` inválido: `422`.
- Borrar una tarea deja sus sesiones con `taskId` nulo (cuentan en los totales, no en las tareas).
