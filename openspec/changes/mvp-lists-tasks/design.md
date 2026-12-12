# Design — mvp-lists-tasks

Contexto: `docs/architecture.md` §2–3, ADR-002 (API REST `/api/v1`), ADR-004 (cifrado de campos),
ADR-005 (migraciones al arrancar), ADR-007 (frontends). Depende de `mvp-auth` (`authenticate`,
sesiones, `registerUser`). Este change **no** crea subtareas, etiquetas, estrella, búsqueda ni
agrupación (changes 06, 07, 09, 10); solo deja las columnas que `docs/architecture.md` ya prevé.

## Modelo de datos (database)

`apps/api/src/db/schema.ts` agrega dos tablas y una migración generada con `pnpm db:generate`:

| Tabla | Columnas |
|---|---|
| `lists` | `id` uuid pk (default `gen_random_uuid()`), `user_id` uuid FK → `users` ON DELETE CASCADE, `name_enc` text not null, `view_mode` enum `list_view_mode` (`free`,`tag`,`star`) default `free`, `position` text not null, `created_at` timestamptz. Índice `(user_id, position)`. |
| `tasks` | `id` uuid pk, `list_id` uuid FK → `lists` ON DELETE CASCADE, `user_id` uuid FK → `users` ON DELETE CASCADE (desnormalizado para filtrar por dueño), `title_enc` text not null, `notes_enc` text null, `starred` boolean default false, `completed_at` timestamptz null, `position` text not null (índice fraccionario), `created_at`, `updated_at`. Índices `(list_id, position)` y `(user_id)`. |

`position` de listas y tareas es texto fraccionario ordenado con `COLLATE "C"`
(la consulta ordena por `position COLLATE "C"`, así el orden no depende de la configuración regional
de la base). Completar/desmarcar solo cambia `completed_at`; **nunca** `position` (AC-30.2.5).
`view_mode` y `starred` existen ya para no regenerar la tabla en changes 07 y 09; este change no los
expone.

## Cifrado (backend, ADR-004)

- `apps/api/src/lib/crypto.ts`: `createCipher(key: Buffer)` con `encrypt(plain, table, column, rowId)` y
  `decrypt(stored, table, column, rowId)`. AES-256-GCM, IV aleatorio de 96 bits, tag de 128 bits, AAD
  `<tabla>.<columna>:<id de fila>`, formato `v1.<iv b64url>.<ciphertext+tag b64url>`.
  Como el AAD incluye el id, el servicio **genera el uuid en la aplicación** (`randomUUID()`) y lo inserta
  junto con el valor cifrado.
- `loadConfig` exige `DATA_ENCRYPTION_KEY` (base64 de exactamente 32 bytes); falta o inválida ⇒ el error
  de configuración lista el problema con un mensaje claro y la API no arranca (AC-30.6.5). `AppConfig`
  gana `dataEncryptionKey: Buffer`. El valor de la clave nunca aparece en el mensaje.
- Fallo de descifrado (valor alterado, AAD distinto): `app.log.error({ table, column, rowId })` sin el
  valor; para un recurso individual responde 500 `{ error: 'data_unreadable' }`; en colecciones omite la fila.
- Entorno: `DATA_ENCRYPTION_KEY` se agrega a `docker-compose.yml` (valor de desarrollo, no secreto, como los
  demás), a `playwright.config.ts` y al job de CI. `.env.example` ya la documenta.

## API (backend) — todas con `authenticate`, JSON, errores `{ error, message }`

| Método y ruta | Respuesta |
|---|---|
| `GET /lists` | 200 `{ lists: [{ id, name, position, createdAt }] }` ordenadas por `position` |
| `POST /lists` `{ name }` | 201 `{ list }`; nombre 1–100 caracteres tras `trim`, si no 422; más de 100 listas 422 `quota_exceeded` |
| `GET /lists/:id` | 200 `{ list }`; ajena o inexistente **404** (nunca 403) |
| `PATCH /lists/:id` `{ name }` | 200 `{ list }` |
| `DELETE /lists/:id` | 204; borra en cascada sus tareas |
| `GET /lists/:id/tasks` | 200 `{ tasks: [{ id, listId, title, notes, completed, completedAt, position, createdAt, updatedAt }] }` ordenadas por `position`; el cliente separa pendientes y completadas |
| `POST /lists/:id/tasks` `{ title, notes? }` | 201 `{ task }`; se agrega **al final** (posición posterior a la mayor de la lista); título 1–500 tras `trim`, notas ≤ 10 000, más de 2 000 tareas por lista 422 `quota_exceeded` |
| `GET /tasks/:id` | 200 `{ task }`; ajena/inexistente 404 |
| `PATCH /tasks/:id` `{ title?, notes?, completed? }` | 200 `{ task }`; `completed: true` fija `completed_at = now()`, `false` lo limpia; `position` no cambia |
| `DELETE /tasks/:id` | 204; después `GET /tasks/:id` ⇒ 404 |

Toda consulta filtra por `user_id` de la sesión. Los DTO y las constantes de límites
(`LIST_NAME_MAX = 100`, `TASK_TITLE_MAX = 500`, `TASK_NOTES_MAX = 10000`, `MAX_LISTS = 100`,
`MAX_TASKS_PER_LIST = 2000`) viven en `packages/shared/src`; el contrato se documenta en
`apps/api/openapi.yaml`.

Orden fraccionario: `apps/api/src/lib/position.ts` con `positionAfter(last?: string): string` (sin
dependencias nuevas; alfabeto base-62, `a0` para el primero, incrementa el último carácter y extiende
si hace falta) y `positionBetween(a, b)` para los changes de reordenamiento. Este change solo usa `positionAfter`.

Lista inicial: `registerUser` en `modules/auth/service.ts` inserta, dentro de la misma transacción que crea
el usuario, la lista `Tareas` cifrada (AC-30.1.1). El nombre es el literal `Tareas` (la lista es dato del
usuario, no una cadena de interfaz; D-009).

## Frontend (web)

- `apps/web/src/api/client.ts`: métodos `lists.*` y `tasks.*` tipados con los DTO de `@todo/shared`.
- TanStack Query (ADR-007): claves `['lists']` y `['lists', id, 'tasks']`; mutaciones invalidan la clave afectada.
- `features/lists/`: `ListsPage` en la ruta protegida `/` (reemplaza `TaskListHome`, conserva
  `data-testid="task-list-home"`), barra lateral con las listas, botón «Nueva lista», renombrar en línea y
  borrar con diálogo de confirmación propio (`role="alertdialog"`, no `window.confirm`, para que sea
  testeable). La ruta `/lists/:listId` abre una lista; `/` redirige a la primera.
- `features/tasks/`: campo «Agregar una tarea» (Enter envía), fila con casilla, panel de detalle con
  título y notas editables (guarda al perder el foco o con el botón Guardar), botón borrar, y el grupo
  `Completadas (N)` plegable (`aria-expanded`), con el texto tachado (`line-through`). El grupo
  arranca desplegado (decisión 2).
- Todos los textos van en `i18n/es.json` y `en.json` con las mismas claves (ADR-007); hay una prueba
  existente que compara los catálogos.
- Accesibilidad (D-019): etiquetas, foco visible, operable con teclado; sin arrastre en este change.

## Pruebas

API: Vitest contra PostgreSQL real (`createTestDb`), una `*.test.ts` por tarea (≤ 6 pruebas por tarea).
Web: componentes con Testing Library y `fetch` simulado. E2E: Playwright en `e2e/web/` sobre el
proyecto `web-desktop` (el móvil WebKit no guarda cookies `Secure` en http, ver `auth.spec.ts`; por eso
los e2e que dependen de sesión corren en proyectos Chromium).

## Decisiones

1. Límite de título 500 y de nombre 100 (el PRD fija 100 para nombre y 10 000 para notas, no el título): se
   toma 500 por convención.
2. El grupo `Completadas` aparece desplegado al abrir una lista y se pliega con clic; el estado no se persiste (el PRD no pide persistirlo).
3. El orden fraccionario se implementa en el repo (sin dependencia) para no añadir superficie de supply chain.
4. Borrado de lista con confirmación en un diálogo propio, no `window.confirm`.
