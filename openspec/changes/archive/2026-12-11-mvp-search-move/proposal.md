# mvp-search-move

**Objetivo:** Búsqueda dentro de cada lista (con opción de incluir completadas) y mover tareas entre listas.

## User Stories

- **US 30.4 — Búsqueda en cada lista** (Full-Stack Developer)
  1. Dado una lista con tareas, cuando escribe un texto en el buscador de la lista, entonces solo ve las tareas pendientes cuyo título o notas contienen ese texto, sin distinguir mayúsculas ni acentos.
  2. Dado el cuadro `Incluir completadas` marcado, cuando busca un texto, entonces también ve las tareas completadas que coinciden, con el texto tachado.
  3. Dado el cuadro `Incluir completadas` sin marcar, cuando busca un texto que solo está en una tarea completada, entonces no ve resultados y aparece el mensaje de sin resultados.
  4. Dado el buscador con texto, cuando borra el texto, entonces la lista vuelve a mostrarse en su modo de vista anterior.
  5. Dado tareas guardadas cifradas en la base, cuando se hace `GET /api/v1/lists/{id}/tasks?q=leche&includeCompleted=true`, entonces responde 200 solo con las tareas de esa lista que coinciden, pendientes y completadas.
- **US 30.5 — Mover una tarea a otra lista** (Full-Stack Developer)
  1. Dado una tarea con subtareas, etiquetas, estrella y recordatorio, cuando elige `Mover a` y otra de sus listas, entonces la tarea desaparece de la lista de origen y aparece al final de la de destino con todo lo que tenía.
  2. Dado una lista de otro usuario, cuando se hace `PATCH /api/v1/tasks/{id}` con el `listId` de esa lista, entonces recibe 404 y la tarea no se mueve.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 10).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
