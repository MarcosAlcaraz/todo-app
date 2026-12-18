# Design: task-scheduling

## Datos

Migración nueva en `tasks`: `due_date date NULL`, `due_time time NULL` (CHECK: sin fecha no hay hora),
`start_date date NULL`, `someday boolean NOT NULL DEFAULT false`, `priority smallint NOT NULL DEFAULT 0`
(CHECK 0..4; 0 = sin prioridad, 1 = urgente). Índice `(user_id, due_date)` para las vistas del change
`views-today-upcoming`. No son texto del usuario: no se cifran (ADR-004 solo cifra texto libre).

## Contrato (`@todo/shared`)

`TaskDto` añade `dueDate: string | null` (`YYYY-MM-DD`), `dueTime: string | null` (`HH:MM`), `startDate`,
`someday: boolean`, `priority: 0|1|2|3|4`. `UpdateTaskRequest` acepta los mismos campos (null para borrar; borrar la
fecha borra la hora). `ListViewMode` añade `'priority'` y `'due'`. Utilidades puras compartidas en
`packages/shared/src/dates.ts`: validar fecha/hora, sumar días, día local de hoy y la etiqueta relativa
(`dueBucket(date, today)` → `overdue | today | tomorrow | week | later | none`).

## Fechas flotantes

Una fecha es un día del calendario sin zona: «hoy» lo decide el dispositivo que muestra la tarea. Así una tarea de
«viernes» es del viernes en cualquier zona, como en otras apps de tareas.

## UI

- Web: en el detalle, campos fecha, hora, inicio, casilla «Algún día» y selector de prioridad; en la fila, chip de
  fecha (rojo si vencida), «Desde…», «Algún día» y marca de prioridad; selector de agrupación con las dos opciones
  nuevas.
- Android: lo mismo con los selectores nativos de fecha y hora y un selector de prioridad.

## Testing strategy

API (Vitest + PostgreSQL): validación, borrar fecha borra hora, CHECKs, DTO. Shared: `dates.ts`. Web (Testing
Library): editar y mostrar. Mobile: agrupación por prioridad y fecha.
