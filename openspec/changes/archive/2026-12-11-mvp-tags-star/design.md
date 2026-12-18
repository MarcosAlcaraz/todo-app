# Design — mvp-tags-star

Contexto: ADR-002 (API `/api/v1`), ADR-004 (cifrado de campos), ADR-005 (migraciones), ADR-007 (frontends,
textos solo en i18n). Depende de `mvp-lists-tasks` y `mvp-subtasks` (patrón de módulo, `TaskDto`, `TasksPanel`).
Este change **no** agrupa ni filtra por etiqueta o estrella (`view_mode` tag/star pertenece a
`mvp-ordering-grouping`) ni busca por etiqueta (`mvp-search-move`); solo crea, asigna, muestra y borra etiquetas
y marca/desmarca la estrella.

## Modelo de datos (database)

`tasks.starred` (boolean not null default false) **ya existe** desde `mvp-lists-tasks`: la estrella no necesita
migración. Nuevas tablas, con una migración generada por `pnpm db:generate`:

| Tabla `tags` | Tipo |
|---|---|
| `id` | uuid pk (lo genera el servicio; entra en el AAD del cifrado) |
| `user_id` | uuid FK → `users` ON DELETE CASCADE |
| `name_enc` | text not null (cifrado, ADR-004) |
| `color` | text not null, check `^#[0-9a-fA-F]{6}$` |
| `created_at` | timestamptz default now() |

Índice `(user_id)`. Las etiquetas son del usuario, por eso están disponibles en todas sus listas (AC-40.1.1).

| Tabla `task_tags` | Tipo |
|---|---|
| `task_id` | uuid FK → `tasks` ON DELETE CASCADE |
| `tag_id` | uuid FK → `tags` ON DELETE CASCADE |
| `user_id` | uuid FK → `users` ON DELETE CASCADE (filtro por dueño) |

PK `(task_id, tag_id)`, índice `(tag_id)`. Borrar la etiqueta borra sus filas de `task_tags` por cascada y no
toca `tasks` (AC-40.1.3); borrar la tarea, la lista o el usuario limpia las asignaciones.

## API (backend) — todas con `authenticate`, JSON, errores `{ error, message }`

Plugin `apps/api/src/modules/tags/` (routes, service, repository) registrado en `buildApp()`.

| Método y ruta | Respuesta |
|---|---|
| `GET /tags` | 200 `{ tags: [{ id, name, color, createdAt }] }` por `created_at` |
| `POST /tags` `{ name, color }` | 201 `{ tag }`; nombre 1–50 tras `trim`, color `#RRGGBB`, máx. 100 por usuario (422 `quota_exceeded`) |
| `PATCH /tags/:id` `{ name?, color? }` | 200 `{ tag }` |
| `DELETE /tags/:id` | 204; las tareas conservan todo lo demás |
| `PUT /tasks/:id/tags` `{ tagIds: string[] }` | 200 `{ task }`; reemplaza el conjunto (máx. 20, sin repetidos); etiqueta ajena o inexistente ⇒ 404 |

Tarea: `PATCH /tasks/:id` acepta `starred: boolean` (422 si no es booleano) y no toca `position` ni `completed`.
`TaskDto` gana `starred: boolean` y `tags: TagDto[]` (`{ id, name, color }`, ordenadas por `created_at` de la
etiqueta). Las etiquetas de las tareas de una lista se leen con **una** consulta (`task_tags` ⋈ `tags` por
`task_id IN (…)`), sin N+1, en `GET /lists/:id/tasks`, `GET /tasks/:id` y las respuestas de crear/editar.
Tarea o etiqueta ajena o inexistente ⇒ 404 (nunca 403); toda consulta filtra por `user_id` de la sesión.

DTO, requests y constantes (`TAG_NAME_MAX = 50`, `MAX_TAGS_PER_USER = 100`, `MAX_TAGS_PER_TASK = 20`,
`TAG_COLORS` paleta de la UI) en `packages/shared/src`; contrato en `apps/api/openapi.yaml`.

## Frontend (web)

- `apps/web/src/api/client.ts`: `tags.list/create/update/remove` y `tasks.setTags(id, tagIds)`; `fakeApi`
  los soporta y `makeTask` incluye `starred: false, tags: []`.
- `features/tasks/`: la fila de la tarea muestra un botón de estrella (`aria-pressed`, `aria-label` «Marcar
  como importante «X»» / «Quitar importancia de «X»», ★ rellena / ☆ vacía) y las etiquetas como chips con su
  color de fondo y el nombre.
- El detalle de la tarea tiene la sección «Etiquetas»: casillas de las etiquetas existentes para asignar y
  quitar, y un formulario «Nueva etiqueta» (nombre + selector de color de la paleta) que la crea y la asigna.
  Cada etiqueta tiene botón «Borrar etiqueta «X»» que la quita de todas las tareas abiertas en pantalla.
- Textos solo en `i18n/es.json` y `en.json` con las mismas claves. Accesibilidad: etiquetas, teclado, foco
  visible, el color nunca es el único portador de información (el chip lleva el nombre).

## Pruebas

API: Vitest con PostgreSQL real (`createTestDb`), con `tests/tags-cascade.sh` que falla fuerte si falta la
base y corre solo `tag-cascade` (AC-40.1.3). Web: componentes con Testing Library y `fakeApi`. E2E:
Playwright en `e2e/web/tags.spec.ts` y `e2e/web/star.spec.ts` (WebKit omitido por la cookie `Secure`).

## Decisiones

1. `starred` ya existe en la tabla: no hay migración para la estrella.
2. Color como hex `#RRGGBB` validado en la API; la UI ofrece una paleta fija de 8 colores (el PRD no fija paleta).
3. Nombre de etiqueta sin unicidad (está cifrado; evitar duplicados no lo pide ningún criterio).
4. Asignación por `PUT /tasks/:id/tags` (reemplaza el conjunto) en vez de endpoints por par, para dejar la
   operación idempotente y de una sola ida.
5. Topes 100 etiquetas por usuario y 20 por tarea, por analogía con D-013; el PRD no los fija.
