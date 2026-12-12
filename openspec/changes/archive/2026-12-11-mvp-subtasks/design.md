# Design — mvp-subtasks

Contexto: `docs/architecture.md` §2–3 (tabla `subtasks`, un nivel, D-008; borrado en cascada A-012),
ADR-002 (API `/api/v1`), ADR-004 (cifrado de campos), ADR-005 (migraciones), ADR-007 (frontends).
Depende de `mvp-lists-tasks` (tablas `lists`/`tasks`, `position.ts`, `crypto.ts`, `TasksPanel`).
Este change **no** reordena subtareas por arrastre ni las mueve entre tareas (changes 09, 10);
solo agrega, lista, edita, completa y borra, con orden de inserción.

## Modelo de datos (database)

`apps/api/src/db/schema.ts` agrega la tabla `subtasks` y una migración generada con `pnpm db:generate`:

| Columna | Tipo |
|---|---|
| `id` | uuid pk (el servicio lo genera, el AAD del cifrado lo incluye) |
| `task_id` | uuid FK → `tasks` ON DELETE CASCADE (AC-30.3.3) |
| `user_id` | uuid FK → `users` ON DELETE CASCADE (desnormalizado para filtrar por dueño) |
| `title_enc` | text not null (cifrado, ADR-004) |
| `completed` | boolean not null default false |
| `position` | text not null (índice fraccionario, orden `COLLATE "C"`) |
| `created_at` | timestamptz default now() |

Índices `(task_id, position)` y `(user_id)`. Un solo nivel: no hay `parent_subtask_id`.
Borrar la tarea (o su lista, o el usuario) borra las subtareas por cascada de FK, sin lógica en la app.

## API (backend) — todas con `authenticate`, JSON, errores `{ error, message }`

Plugin `apps/api/src/modules/subtasks/` (routes, service, repository) registrado en `buildApp()`.

| Método y ruta | Respuesta |
|---|---|
| `GET /tasks/:id/subtasks` | 200 `{ subtasks: [{ id, taskId, title, completed, position, createdAt }] }` ordenadas por `position` |
| `POST /tasks/:id/subtasks` `{ title }` | 201 `{ subtask }`; al final (`positionAfter`); título 1–500 tras `trim`, si no 422; más de 100 por tarea 422 `quota_exceeded` |
| `PATCH /subtasks/:id` `{ title?, completed? }` | 200 `{ subtask }`; `position` no cambia |
| `DELETE /subtasks/:id` | 204 |

Tarea o subtarea ajena o inexistente ⇒ 404 (nunca 403). Toda consulta filtra por `user_id` de la sesión.

Contador: `TaskDto` gana `subtaskTotal: number` y `subtaskDone: number`, calculados en la misma consulta de
`GET /lists/:id/tasks`, `GET /tasks/:id` y las respuestas de crear/editar tarea (agregación por `task_id`,
sin N+1). Así la fila de la tarea muestra `0/2` sin pedir las subtareas una por una.

DTO y constante `MAX_SUBTASKS_PER_TASK = 100` en `packages/shared/src`; contrato en `apps/api/openapi.yaml`.

## Frontend (web)

- `apps/web/src/api/client.ts`: `subtasks.list(taskId)`, `create`, `update`, `remove`.
- `features/tasks/`: en el panel de detalle de la tarea (`TaskDetail`) una sección «Subtareas» con la lista
  ordenada, campo «Agregar una subtarea» (Enter envía y limpia), casilla por subtarea (completada se tacha con
  `text-decoration: line-through`) y botón de borrar. Las subtareas se cargan al abrir el detalle.
- Contador: la fila de la tarea muestra `done/total` (p. ej. `0/2`) cuando `subtaskTotal > 0`, con
  `aria-label` «Subtareas completadas: 0 de 2»; se actualiza localmente al agregar, completar o borrar.
- Textos solo en `i18n/es.json` y `en.json` con las mismas claves (ADR-007). Accesibilidad: etiquetas,
  teclado, foco visible (D-019).

## Pruebas

API: Vitest con PostgreSQL real (`createTestDb`), incluido un script `tests/subtasks-cascade.sh` que
falla fuerte si falta la base (no se salta en silencio) para AC-30.3.3. Web: componentes con Testing Library
y `fakeApi`. E2E: Playwright en `e2e/web/subtasks.spec.ts` (proyectos Chromium; WebKit omitido por la
cookie `Secure`, ver `helpers.ts`).

## Decisiones

1. El contador viaja en el `TaskDto` (no se calcula en el cliente pidiendo subtareas) para que la lista
   muestre `0/2` sin N+1.
2. Tope de 100 subtareas por tarea y título 1–500, por analogía con D-013 y el título de tarea; el PRD no fija el tope.
3. Las subtareas se editan/completan desde el detalle de la tarea; el orden es el de inserción (sin arrastre).
4. Completar todas las subtareas no completa la tarea padre (el PRD no lo pide).
