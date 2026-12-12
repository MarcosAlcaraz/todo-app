# Tasks — mvp-search-move

- [x] 1.1 API: búsqueda `q` e `includeCompleted` en `GET /lists/:id/tasks`
  - **Change:** mvp-search-move
  - **Spec:** `openspec/changes/mvp-search-move/specs/list-search.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-30.4
  - **Acceptance:** AC-30.4.5
  - **Owner profile:** backend
  - **Dependencies:** none
  - **Definition of done:** `normalizeForSearch` (NFD, sin marcas diacríticas, minúsculas) en `apps/api/src/lib/search.ts`; `GET /lists/:id/tasks` en `modules/tasks/` (routes, service, repository) acepta `q` e `includeCompleted` según design.md: sin `q` (o vacío tras `trim`) el contrato actual no cambia; con `q` descifra título y notas en el servicio y devuelve solo las tareas de esa lista que contienen el texto sin distinguir mayúsculas ni acentos, en orden de `position` y con etiquetas; solo pendientes salvo `includeCompleted=true`; `q` de más de `TASK_TITLE_MAX` ⇒ 422; lista ajena ⇒ 404; 401 sin sesión; filas ilegibles se omiten y registran como hoy; `GET /lists/{id}/tasks` en `apps/api/openapi.yaml` documenta ambos parámetros; pruebas en `apps/api/test/task-search.test.ts` (tareas creadas por la API, leyendo con SQL directo que `title_enc` y `notes_enc` no contienen el texto en claro; `q=leche&includeCompleted=true` devuelve solo las de esa lista que coinciden, pendientes y completadas, y no las de otra lista del mismo usuario; sin `includeCompleted` omite las completadas; `q=CAFE` encuentra «Café con leche» y una nota «cafetería»; coincidencia por notas; `q` sin coincidencias ⇒ `tasks: []`; lista ajena ⇒ 404; sin sesión ⇒ 401) y `apps/api/test/search-normalize.test.ts` (acentos, mayúsculas, cadena vacía).
  - **Verification gate:** cmd:bash tests/api-with-db.sh task-search search-normalize tasks
  - **mockup_ref:** n/a

- [x] 1.2 API: mover una tarea a otra lista con `PATCH /tasks/:id` `{ listId }`
  - **Change:** mvp-search-move
  - **Spec:** `openspec/changes/mvp-search-move/specs/task-move-list.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-30.5
  - **Acceptance:** AC-30.5.2
  - **Owner profile:** backend
  - **Dependencies:** 1.1
  - **Definition of done:** `UpdateTaskRequest.listId?: string` en `packages/shared/src`; `service.update` en `modules/tasks/service.ts` valida uuid (422), comprueba con `lists.findList` que la lista es del usuario (ajena o inexistente ⇒ 404 sin mover nada), trata la misma lista como no-op, devuelve 422 `quota_exceeded` si el destino tiene `MAX_TASKS_PER_LIST`, y en una transacción cambia `list_id` y pone `position = positionAfter(lastTaskPosition(destino))` conservando los demás campos del `PATCH`; `repository.updateTask` acepta `listId` y `position`; subtareas, etiquetas, estrella y recordatorio quedan intactos; `POST /tasks/:id/move` y los demás `PATCH` no cambian; `openapi.yaml` documenta `listId`; pruebas en `apps/api/test/task-list-move.test.ts` (una tarea con subtareas, etiquetas, estrella y recordatorio pendiente movida a otra lista propia: `GET` de origen ya no la trae, `GET` de destino la trae al final con `starred`, `tags`, `subtaskTotal` y `reminder` iguales y `GET /tasks/:id/subtasks` intacto; `listId` de una lista de otro usuario ⇒ 404 y, con SQL directo, la fila conserva `list_id` y `position`; `listId` inexistente ⇒ 404; `listId: 'x'` ⇒ 422; misma lista ⇒ `position` igual; destino lleno ⇒ 422 `quota_exceeded`; 401 sin sesión) y las de `tasks.test.ts` y `task-move.test.ts` siguen en verde.
  - **Verification gate:** cmd:bash tests/api-with-db.sh task-list-move tasks task-move
  - **mockup_ref:** n/a

- [x] 1.3 Web: buscador de la lista con «Incluir completadas»
  - **Change:** mvp-search-move
  - **Spec:** `openspec/changes/mvp-search-move/specs/list-search.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-30.4
  - **Acceptance:** AC-30.4.1, AC-30.4.2, AC-30.4.3, AC-30.4.4
  - **Owner profile:** frontend
  - **Dependencies:** 1.1
  - **Definition of done:** `api.tasks.list(listId, opts?)` en `apps/web/src/api/client.ts` agrega `q` e `includeCompleted` solo con texto; `fakeApi` filtra `GET /lists/:id/tasks` por `q` (sin acentos ni mayúsculas, título o notas) e `includeCompleted`; en `features/tasks/TasksPanel.tsx` campo `type="search"` con `aria-label` «Buscar en la lista» y cuadro «Incluir completadas» (desmarcado), consulta con retardo de 250 ms que descarta respuestas viejas, resultados en un estado aparte y lista plana «Resultados de búsqueda» en orden de `position` sin asas de arrastre, completadas con título tachado, mensaje `tasks.searchEmpty` sin coincidencias y `tasks.loadError` si falla; al borrar el texto vuelve la vista previa (libre, etiqueta o estrella) sin llamar `setViewMode` ni `move`; completar, estrella, editar y borrar sobre un resultado lo mantienen sincronizado; textos solo en `i18n/es.json` y `en.json` con las mismas claves; pruebas de componente en `apps/web/src/features/tasks/search.test.tsx` (buscar «cafe» muestra «Café» y no una tarea completada; con «Incluir completadas» aparece la completada tachada; sin marcarlo y buscando un texto solo de la completada aparece el mensaje de sin resultados; borrar el texto restaura la lista agrupada por estrella de una lista con `viewMode: 'star'`); prueba e2e en `e2e/web/search.spec.ts` (usuario nuevo con tareas «Café con leche», «Pan» y una completada «Leche de avena»: buscar «CAFE» muestra solo la primera; «leche» sin marcar muestra solo la pendiente y marcando el cuadro aparece la completada tachada; buscar un texto que solo tiene la completada sin marcar muestra «Sin resultados.»; borrar el texto muestra de nuevo la lista).
  - **Verification gate:** playwright:e2e/web/search.spec.ts
  - **mockup_ref:** n/a

- [x] 1.4 Web: «Mover a» otra lista desde el detalle de la tarea
  - **Change:** mvp-search-move
  - **Spec:** `openspec/changes/mvp-search-move/specs/task-move-list.md`
  - **Spec wave slice:** n/a
  - **Stories:** US-30.5
  - **Acceptance:** AC-30.5.1
  - **Owner profile:** frontend
  - **Dependencies:** 1.2, 1.3
  - **Definition of done:** `ListsPage` pasa `lists` a `TasksPanel`; `TaskDetail` muestra un `<select>` con etiqueta «Mover a» y las demás listas del usuario (omitido si no hay otra); al elegir una llama `api.tasks.update(id, { listId })`, quita la tarea de `tasks` y `results` y cierra el detalle; un fallo muestra `tasks.actionError` y deja todo igual; `fakeApi` soporta `PATCH /tasks/:id` con `listId` (cambia `listId` y pone `position` al final de la destino); textos solo en `i18n/es.json` y `en.json` con las mismas claves; pruebas de componente en `apps/web/src/features/tasks/move.test.tsx` (con dos listas, elegir «Mover a» → «Compras» llama `update` con `{ listId }` y la tarea desaparece del panel; un fallo muestra el aviso y la tarea sigue; con una sola lista no hay selector); prueba e2e en `e2e/web/move.spec.ts` (usuario nuevo con dos listas; en la primera una tarea con subtarea, etiqueta, estrella y recordatorio; elegir «Mover a» la otra lista: desaparece de la primera; al abrir la segunda aparece al final, después de una tarea previa, con la estrella marcada, la etiqueta, el contador de subtareas y el recordatorio visibles, también tras recargar).
  - **Verification gate:** playwright:e2e/web/move.spec.ts
  - **mockup_ref:** n/a
