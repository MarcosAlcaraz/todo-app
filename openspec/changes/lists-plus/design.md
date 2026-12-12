# Design: lists-plus

## Datos

Migración nueva:

- `lists`: `color text NULL` (CHECK `#RRGGBB`), `archived_at timestamptz NULL`, `parent_id uuid NULL` (FK a `lists`,
  `ON DELETE SET NULL`), `reusable boolean NOT NULL DEFAULT false`. CHECK `parent_id <> id`.
- `tags`: `position text NOT NULL` (backfill por fecha de creación) e índice `(user_id, position)`.

Las reglas de un solo nivel (el padre no tiene padre, la hija no tiene hijas, mismo dueño) se validan en el servicio
dentro de una transacción.

## Contrato (`@todo/shared`)

`ListDto` añade `color`, `archived: boolean`, `parentId`, `reusable`, `taskCount`, `doneCount`.
`PATCH /lists/:id` acepta `color` (de `TAG_COLORS` o null), `archived` (boolean; archivar un padre archiva sus
hijas), `parentId` (uuid o null) y `reusable`. `POST /lists/:id/reset` reabre tareas y subtareas.
`GET /lists` devuelve también las archivadas (el cliente las separa).

`TagFullDto` añade `position` y `taskCount`. `PUT /tags/order { ids }` reescribe el orden (los ids deben ser
exactamente las etiquetas del usuario). `POST /tags/:id/merge { into }` mueve las asignaciones a la etiqueta destino
(sin duplicar) y borra la de origen, en una transacción.

## Deshacer

Sin cambios de API: completar se deshace con el PATCH contrario; borrar se retrasa en el cliente (aviso de 5 s; la
tarea se oculta y el `DELETE` se envía al cerrarse el aviso o al salir de la pantalla). Web: `UndoToast`. Android:
barra inferior propia.

## UI

- Web: punto de color, progreso `n/m`, sublistas sangradas y sección plegable «Archivadas» en la barra lateral; en la
  cabecera de la lista, menú con color, mover dentro de…, reutilizable, reiniciar y archivar. Página `/tags` para
  administrar etiquetas (arrastrar para ordenar, renombrar, color, fusionar, borrar).
- Android: lo mismo en la pantalla de listas (pulsación larga → acciones), pantalla «Etiquetas» desde Cuenta y aviso
  con Deshacer.

## Testing strategy

API (Vitest + PostgreSQL): color, archivar con hijas, reglas de anidación, progreso, reiniciar, orden y fusión de
etiquetas. Shared: árbol de listas. Web (Testing Library): archivar/restaurar, sublista, reiniciar, etiquetas,
deshacer. Mobile: árbol de listas y temporizador de deshacer (lógica pura).
