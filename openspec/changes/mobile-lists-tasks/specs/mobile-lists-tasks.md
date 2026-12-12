# Spec: mobile-lists-tasks (change mobile-lists-tasks)

Cubre US M2.1 a M2.4. Decisiones: `design.md`.

## Requirement: listas
- `GET /api/v1/lists` al abrir y al deslizar para refrescar; orden por `position`.
- Crear (`POST /lists`), renombrar (`PATCH /lists/:id`) y borrar (`DELETE /lists/:id`, con confirmación).
- `invalid_input` y `quota_exceeded` se muestran con texto propio en es/en.

## Requirement: tareas de una lista
- `GET /api/v1/lists/:id/tasks`; pendientes en orden de `position`, agrupadas según `viewMode` (`tag`: por
  etiqueta, ordenadas por nombre, «Sin etiqueta» al final; `star`: «Importantes» y «Otras»).
- Completadas en un grupo plegable con su número.
- Agregar (`POST /lists/:id/tasks`), marcar (`PATCH /tasks/:id {completed}`) y estrella
  (`PATCH /tasks/:id {starred}`) con actualización optimista y reversión ante error.
- Búsqueda con `?q=` (y `includeCompleted=true` si se pide).

## Requirement: detalle de tarea
- Título y notas (`PATCH /tasks/:id`), subtareas (`GET|POST /tasks/:id/subtasks`, `PATCH|DELETE
  /subtasks/:id`), etiquetas (`GET /tags`, `POST /tags`, `PUT /tasks/:id/tags`), mover
  (`PATCH /tasks/:id {listId}`) y borrar (`DELETE /tasks/:id`, con confirmación).

## Requirement: cuenta
- Muestra usuario y servidor; «Cambiar servidor» y «Cerrar sesión» se comportan como en `mobile-foundation`.
