# Design: import-export

## Formato

`packages/shared/src/transfer.ts`: `{ format: 'its-done-export', version: 1, exportedAt, lists, tags }`. Sin ids del
servidor: cada lista indica su padre por índice y cada tarea sus etiquetas por nombre, así el archivo sirve para
cualquier cuenta o servidor. Recordatorios: `{ remindAt, timeZone, beforeDue }`.

## API

- `GET /me/export?format=json|csv` con `Content-Disposition: attachment` y `Cache-Control: no-store`. Los valores
  que no se pueden descifrar se omiten y se registran (sin el valor). El CSV lleva BOM, comillas RFC 4180 y anula
  fórmulas (`=`, `+`, `-`, `@` al inicio se prefijan con `'`).
- `POST /me/import` (hasta 10 MB): primero valida todo el archivo con las mismas reglas que las rutas
  (`parseTitle`, `parseNotes`, `parseSchedule` exportados del servicio de tareas) y los límites (`MAX_LISTS`,
  `MAX_TASKS_PER_LIST`, `MAX_SUBTASKS_PER_TASK`, `MAX_TAGS_PER_USER`, `MAX_TAGS_PER_TASK`); después inserta todo en
  una transacción, en lotes. Etiquetas por nombre sin distinguir mayúsculas; listas al final; nada pasa a ser Entrada;
  sublistas de un nivel. Recordatorios relativos se recalculan; los pasados o de tareas completadas no se importan.
  Respuesta `201 { result: { lists, tasks, subtasks, tags, reminders } }`; errores `422 invalid_input|quota_exceeded`.

## Clientes

- **Web:** `BackupSection` en `/settings`: descarga por `Blob` y enlace temporal; importación con `<input type=file>`.
- **Android:** `BackupSettings` en Cuenta con `expo-file-system` (archivo en caché), `expo-sharing` y
  `expo-document-picker` (cualquier tipo, se valida el contenido); tras importar, sincroniza recordatorios.
