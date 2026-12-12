# Spec — mover una tarea a otra lista

## Requirement: mover con todo su contenido (US 30.5)
- WHEN el usuario elige `Mover a` y otra de sus listas THEN la tarea desaparece de la lista de origen y aparece al
  final de la de destino con sus subtareas, etiquetas, estrella y recordatorio (AC-30.5.1).

## Requirement: solo a listas propias (US 30.5)
- WHEN se hace `PATCH /api/v1/tasks/{id}` con el `listId` de una lista de otro usuario (o inexistente) THEN
  responde 404 y la tarea no se mueve (AC-30.5.2).
- `listId` que no es uuid ⇒ 422; destino con 2000 tareas ⇒ 422 `quota_exceeded`; misma lista ⇒ sin cambios.
