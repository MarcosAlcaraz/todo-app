# recurring-tasks

**Objetivo:** tareas que se repiten: cada N días, semanas (con días concretos), meses o años, contando desde la
fecha. Al completarla aparece la siguiente. En la API, la web y la app Android. Inspirado en OpenTodo (#5);
implementación propia.

## User Stories

- **US R1 — Regla** (Usuario)
  1. Dada una tarea con fecha, elijo «No se repite», diaria, semanal, mensual o anual, «cada N» (1–365) y, si es
     semanal, los días (p. ej. lunes y jueves). Sin fecha no se puede (la API responde `422`); quitar la fecha quita la
     regla.
  2. La fila muestra «🔁 Cada semana (lun, jue)».
- **US R2 — Siguiente ocurrencia** (Usuario)
  1. Cuando completo una tarea recurrente, se crea la siguiente en la misma lista con el mismo texto, estrella,
     prioridad, regla, etiquetas y subtareas (pendientes), la fecha siguiente según la regla y la fecha de inicio y el
     recordatorio corridos los mismos días (el recordatorio conserva la hora local aunque cambie el horario de
     verano).
  2. Si la reabro (o pulso Deshacer), la siguiente desaparece mientras siga sin completar.

Fuera de alcance: repetir «desde que la completo», fin de la serie (fecha o número de veces), editar toda la serie.
