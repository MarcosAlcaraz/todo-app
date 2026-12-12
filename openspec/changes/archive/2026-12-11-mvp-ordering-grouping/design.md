# Design — mvp-ordering-grouping

Depende de `mvp-tags-star` (etiquetas y estrella ya en `TaskDto`). Decisiones de base: D-005
(`lists.view_mode`), ADR-007 (`@dnd-kit/core` + `@dnd-kit/sortable`), `docs/architecture.md`
(orden libre = índice fraccionario en `tasks.position`; mover reescribe solo la `position` de la tarea movida).

## Hallazgo: no hay migración

`lists.view_mode` (`list_view_mode`: `free` | `tag` | `star`, default `free`) ya existe desde
`0001_strong_legion.sql`, y `tasks.position` también. Este change no toca el esquema ni genera migración;
solo expone `view_mode` en la API.

## API

### Mover una tarea: `POST /api/v1/tasks/:id/move`

- Body: `{ "beforeId": "<uuid>" | null }`. `beforeId` es la tarea delante de la cual queda la movida;
  `null` = al final de la lista.
- El servidor calcula la nueva `position` con `positionBetween(prev, next)`, donde `next` es la `position` de
  `beforeId` y `prev` la de su predecesora **en toda la lista** (completadas incluidas, ordenando con
  `COLLATE "C"`), excluyendo a la tarea movida; sin predecesora `prev = null`; con `beforeId = null`,
  `next = null` y `prev` = última posición. Así el cliente no necesita conocer posiciones y completar una tarea
  no rompe el orden.
- Solo se hace `UPDATE tasks SET position = $new, updated_at = now()` de la fila movida (AC-40.3.2); ninguna
  otra fila cambia. Responde `200 { task }` (TaskDto con etiquetas).
- Errores: `beforeId` no es uuid o es el id de la propia tarea ⇒ 422 `invalid_input`; tarea o `beforeId` ajenos,
  inexistentes o de otra lista ⇒ 404; sin sesión ⇒ 401. Es una ruta nueva en `modules/tasks/routes.ts` (ADR-002).
- `PATCH /tasks/:id` sigue sin aceptar `position`.

### `positionBetween(prev: string | null, next: string | null): string` en `apps/api/src/lib/position.ts`

Mismo alfabeto base-62 ASCII que `positionAfter`. Devuelve una clave `k` con `prev < k < next` bajo orden de
unidades de código (= `COLLATE "C"`): punto medio dígito a dígito; si no cabe un dígito entre ambos, alarga la
clave. `prev = null` ⇒ antes de `next`; `next = null` ⇒ equivale a `positionAfter(prev)`; ambos `null` ⇒ `a0`.
Si `prev >= next` lanza error (el servicio nunca lo permite). Las claves nunca terminan en el primer dígito
(`0`), para que siempre haya espacio antes de ellas.

### Modo de agrupación por lista

- `ListDto` gana `viewMode: 'free' | 'tag' | 'star'` (tipo `ListViewMode` en `packages/shared`).
- `PATCH /lists/:id` acepta `name` y/o `viewMode` (al menos uno; `viewMode` fuera del enum ⇒ 422;
  `name` conserva sus reglas). Es el contrato que hace persistir el modo tras recargar y entre dispositivos
  (AC-40.4.4). Cambiar el modo **no** toca `tasks.position`.
- `openapi.yaml` se actualiza con la ruta nueva y los campos nuevos.

## Web

- Dependencias nuevas con versión exacta en `apps/web/package.json`: `@dnd-kit/core`, `@dnd-kit/sortable`,
  `@dnd-kit/utilities`.
- **Orden libre** (`viewMode = free`): las tareas pendientes de `TasksPanel` forman un `SortableContext`.
  Sensores: `PointerSensor` (distancia de activación 8 px, para que el clic en el título no arrastre),
  `TouchSensor` (retraso de pulsación 250 ms, tolerancia 5 px, mitiga R-002 del PRD) y `KeyboardSensor`
  sobre un botón de asa «Reordenar «X»» con `aria-label` (alternativa de teclado, D-019). Al soltar: el estado se
  actualiza de forma optimista, se llama `api.tasks.move(id, beforeId)` y se reemplaza con la tarea devuelta; si
  falla, se revierte y se muestra el aviso existente. Las completadas no se arrastran.
- **Agrupar** (`viewMode = tag | star`): un selector «Agrupar por» (Orden libre / Etiqueta / Estrella) junto al
  título de la lista. Es solo una vista derivada: la lista `sorted` por `position` se reparte en grupos
  conservando ese orden dentro de cada grupo, nunca se reescribe `position`. En grupos no se arrastra (el
  asa no se muestra). Por etiqueta: un grupo por etiqueta usada en la lista, ordenados por nombre; una tarea con
  dos etiquetas aparece en ambos grupos; las sin etiqueta van al final en «Sin etiqueta». Por estrella:
  «Importantes» primero y «Otras» después (los grupos vacíos no se muestran). Cada grupo es una sección con
  encabezado (`h3`) y su `ul`.
- `ListsPage` pasa `viewMode` a `TasksPanel`; el cambio llama `api.lists.setViewMode(id, mode)` y actualiza el
  estado de listas de `ListsPage` (callback `onViewModeChange`), de modo que volver a una lista conserva el
  modo sin refetch; al recargar o entrar desde otro dispositivo `GET /lists` ya trae `viewMode`.
- Textos nuevos solo en `i18n/es.json` y `en.json` con las mismas claves (ADR-007).
- `fakeApi` soporta `POST /tasks/:id/move` y `PATCH /lists/:id` con `viewMode`.

## Pruebas (presupuesto)

API: `position.test.ts` (propiedades de `positionBetween`), `task-move.test.ts`, `list-view-mode.test.ts`.
Web (componente): `ordering.test.tsx`, `grouping.test.tsx`. e2e: `ordering.spec.ts`, `grouping.spec.ts`.
Un test por criterio donde aplica; el arrastre táctil real (AC-40.3.3) solo en e2e, en el proyecto
`web-mobile-chromium` con eventos táctiles de CDP (`Input.dispatchTouchEvent`: touchStart, pausa >250 ms,
touchMove, touchEnd); en WebKit se omite como el resto de los specs de sesión (`skipOnWebkit`, la cookie
`Secure` no se guarda por http).
