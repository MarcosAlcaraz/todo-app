# reminders-plus

**Objetivo:** recordatorios más útiles: relativos a la fecha de la tarea, «Posponer» desde la notificación, un
recordatorio por defecto y el número de tareas de hoy en el icono. En la API, la web y la app Android. Inspirado en
OpenTodo (#32, #33, #34); implementación propia.

## User Stories

- **US R1 — Recordatorio relativo** (Usuario)
  1. En una tarea con fecha puedo elegir «Al vencer», «15 min antes», «1 h antes» o «1 día antes». La hora sale de la
     fecha y la hora de la tarea (las 09:00 si no tiene hora) en mi zona.
  2. Si cambio la fecha o la hora, el recordatorio se mueve con ella; si la fecha queda en el pasado, queda como
     perdido; si quito la fecha, se borra. Un recordatorio a hora fija no se mueve.
  3. En una tarea que se repite, la siguiente ocurrencia hereda el recordatorio relativo calculado para su fecha.
- **US R2 — Posponer** (Usuario)
  1. La notificación de un recordatorio tiene «Posponer 10 min»: sin abrir la app, vuelve a avisar 10 minutos después
     (la web por push y Android localmente; el servidor queda al día en ambos).
- **US R3 — Recordatorio por defecto** (Usuario)
  1. En Ajustes (web) o Cuenta (Android) elijo un recordatorio por defecto (ninguno, al vencer, 15 min, 1 h o 1 día
     antes). Las tareas que reciben fecha y no tienen recordatorio lo reciben, en la zona del dispositivo que lo eligió.
- **US R4 — Contador en el icono** (Usuario)
  1. El icono de la app (Android y la PWA instalada) muestra cuántas tareas hay para hoy (vencidas incluidas, como la
     vista Hoy). Se puede apagar.

Fuera de alcance: varios recordatorios por tarea, recordatorios por ubicación, posponer con duración a elegir en la
notificación.
