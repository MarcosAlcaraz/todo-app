# Design — mvp-search-move

Depende de `mvp-subtasks` y `mvp-tags-star` (subtareas, etiquetas y estrella ya viven en `TaskDto`). Decisiones de base:
ADR-004 (columnas `*_enc` cifradas, descifrado solo en el servicio), ADR-002 (rutas como plugins por dominio),
ADR-007 (textos solo en catálogos i18n), `docs/architecture.md`.

## Hallazgo: no hay migración

`tasks.list_id` y `tasks.position` ya existen y `subtasks`, `task_tags` y `reminders` cuelgan de `tasks.id`
(no de la lista). Mover una tarea es cambiar `list_id` y `position`; subtareas, etiquetas, estrella y recordatorio
viajan solos. Este change no toca el esquema ni genera migración.

## Búsqueda (US 30.4)

### API: `GET /api/v1/lists/:id/tasks?q=&includeCompleted=`

- `q` ausente o vacío (tras `trim`) ⇒ comportamiento actual sin cambios (todas las tareas, pendientes y completadas;
  el cliente las separa). Con `q` no vacío la respuesta solo trae las coincidencias.
- `includeCompleted=true` incluye completadas; cualquier otro valor o ausente ⇒ solo pendientes. Solo se
  interpreta junto con `q`.
- `title` y `notes` están cifrados (`*_enc`, ADR-004), así que SQL no puede filtrar por texto. El servicio lee las
  filas de la lista del usuario (como hoy, máximo 2000 por lista), descifra y filtra en memoria con
  `normalizeForSearch(s) = s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()` aplicado al texto buscado y a
  título y notas; coincide si el título o las notas **contienen** el texto normalizado. Sin índices ni texto plano
  nuevo en la base. `normalizeForSearch` vive en `apps/api/src/lib/search.ts` (función pura, con prueba propia).
- El filtro por completadas puede aplicarse en SQL (`completed_at IS NULL`) antes de descifrar.
- Mantiene el orden por `position`, las etiquetas (`tagsOfTasks`) y el resto de `TaskDto`. Filas ilegibles se omiten
  y se registran como hoy. `q` de más de `TASK_TITLE_MAX` caracteres ⇒ 422 `invalid_input`. Lista ajena o
  inexistente ⇒ 404; sin sesión ⇒ 401.
- `GET /lists/:id/tasks` sin `q` conserva su contrato; `openapi.yaml` documenta los dos parámetros de query.

### Web

- `api.tasks.list(listId, { q, includeCompleted })` agrega la query solo cuando hay texto.
- `TasksPanel` gana un campo `type="search"` (`aria-label` «Buscar en la lista») y un cuadro «Incluir completadas»
  (desmarcado por defecto). El texto se consulta al servidor con un retardo de 250 ms (las respuestas viejas se
  descartan), y el estado de la lista completa (`tasks`) **no se toca**: los resultados viven en un estado aparte
  (`results`).
- Con texto: una única lista plana «Resultados de búsqueda» en orden de `position` (sin asas de arrastre ni
  agrupación; las completadas con el título tachado, con la misma clase CSS que ya usan en su grupo). Si no hay
  coincidencias aparece `tasks.searchEmpty` («Sin resultados.»). Un fallo muestra `tasks.loadError`.
- Al borrar el texto se descartan los resultados y la vista vuelve a pintarse desde `tasks` con el `viewMode` de la
  lista, que nunca cambió (AC-30.4.4). Marcar o desmarcar el cuadro con texto vuelve a consultar. Editar, completar,
  estrella y borrar sobre un resultado actualizan también `results`.

## Mover a otra lista (US 30.5)

### API: `PATCH /api/v1/tasks/:id` acepta `listId`

- `UpdateTaskRequest` gana `listId?: string`. Debe ser uuid (si no ⇒ 422 `invalid_input`). Se comprueba con
  `lists.findList(db, userId, listId)`: lista inexistente o de otro usuario ⇒ **404** y la tarea no se mueve
  (AC-30.5.2). Tarea ajena ⇒ 404 como hoy.
- Si `listId` es la lista actual ⇒ no-op (la `position` no cambia). Si la lista destino ya tiene `MAX_TASKS_PER_LIST`
  tareas ⇒ 422 `quota_exceeded`.
- En una transacción: `UPDATE tasks SET list_id = $dest, position = positionAfter(lastTaskPosition(dest)),
  updated_at = now()` de esa fila, junto con los demás campos del mismo `PATCH` si venían. La tarea queda **al final**
  de la destino (AC-30.5.1). Subtareas, etiquetas (por usuario, no por lista), estrella y recordatorio no se tocan:
  cuelgan del id de la tarea. Un recordatorio pendiente sigue pendiente.
- `repository.updateTask` acepta `listId` y `position` en su `Partial<Pick<…>>`; `POST /tasks/:id/move` (reordenar
  dentro de la lista) no cambia. `openapi.yaml` documenta `listId` con sus 404 y 422.

### Web

- `api.tasks.update(id, { listId })` ya sirve (`UpdateTaskRequest`). `ListsPage` pasa `lists` a `TasksPanel`.
- En `TaskDetail` aparece un `<select>` «Mover a» con las demás listas del usuario (se omite si solo tiene una).
  Al elegir una: `api.tasks.update(task.id, { listId })`; con éxito la tarea sale de `tasks` y `results` y se cierra
  el detalle; un fallo muestra `tasks.actionError` y no cambia nada. La tarea aparece en la lista destino porque
  `TasksPanel` carga las tareas al abrir la lista (`key={current.id}`) y su `position` la deja al final.
- `fakeApi` soporta `PATCH /tasks/:id` con `listId` (cambia `listId` y pone `position` al final de la destino).

## Tests

Criterios de API (AC-30.4.5, AC-30.5.2): Vitest con base real (`bash tests/api-with-db.sh <archivo>`).
Criterios de UI: pruebas de componente (`pnpm test --project web <nombre>`) y Playwright
(`e2e/web/search.spec.ts`, `e2e/web/move.spec.ts`, con `registerNewUser`/`skipOnWebkit` de `e2e/web/helpers.ts`).

## Riesgos

- Búsqueda en memoria: O(n) por petición con n ≤ 2000 descifrados; aceptable para el MVP y consecuencia directa de
  ADR-004. Si crece, el paso siguiente sería un índice ciego (fuera de alcance).
- La normalización NFD equipara `ñ` con `n` por diseño.
