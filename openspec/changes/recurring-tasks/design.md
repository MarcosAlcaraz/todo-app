# Design: recurring-tasks

## Datos

Migración: tipo `recurrence_unit` (`day|week|month|year`); en `tasks`: `repeat_unit` (nulo = no se repite),
`repeat_interval smallint` (1–365), `repeat_weekdays smallint` (máscara ISO, lunes = bit 0) y `next_task_id`
(FK a `tasks`, `ON DELETE SET NULL`). CHECK: regla solo con fecha.

## Contrato (`@todo/shared`)

`Recurrence { unit, interval, weekdays }`; `TaskDto.recurrence`, `TaskScheduleInput.recurrence`.
`recurrence.ts`: `parseRecurrence`, `nextOccurrence` (meses con recorte al último día: 31 ene → 28 feb; semanas con
días: solo cuenta cada N-ésima semana desde la de la fecha), máscara de días y nombres cortos.

## Completar

En la transacción de `PATCH { completed: true }`, si la tarea pasa de pendiente a completada, tiene regla y no tiene
`next_task_id`: se inserta la siguiente (textos descifrados y vueltos a cifrar con el id nuevo, ADR-004), se copian
etiquetas y subtareas, y el recordatorio se corre con `shiftDaysInZone` (misma hora de pared en su zona). Con la lista
llena (cuota) no se crea. `PATCH { completed: false }` borra la siguiente si sigue pendiente y limpia el enlace.

## UI

Web: «Repetir», «Cada» y días en la sección Planificación; chip 🔁. Android: preajustes (incluye «Días laborables»),
contador y días como botones redondos; texto 🔁 en la fila. Tras completar una recurrente las pantallas recargan.

## Testing strategy

Shared: validación y `nextOccurrence` (bordes de mes, bisiestos, semanas con días e intervalos). API: regla con y sin
fecha, copia completa incluida la zona del recordatorio, reabrir, no recurrentes. `shiftDaysInZone` con cambio de
horario. Web: editor y chip.
