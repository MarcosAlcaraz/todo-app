# Design: views-today-upcoming

## Datos

Migración: `lists.inbox boolean NOT NULL DEFAULT false` con índice único parcial `(user_id) WHERE inbox` (una por
usuario). Backfill: la primera lista activa de cada usuario. El registro crea la lista inicial como Entrada y
`GET /lists` repara cuentas sin Entrada (marca la primera activa).

## API

`GET /api/v1/views/:kind`:

- `today?today=YYYY-MM-DD` y `upcoming?today=…&days=1..31` (7 por defecto): las fechas son flotantes, así que el
  cliente manda su día. Filtros en SQL sobre listas no archivadas; orden `due_date, due_time NULLS LAST, prioridad
  (0 al final), position`.
- `completed?limit=1..100&before=ISO`: `completed_at DESC` con cursor.
- Otro `kind`: 404. Parámetros inválidos: 422.

Reglas de la Entrada en el servicio de listas (borrar, archivar, `parentId` propio o ajeno hacia ella).

## UI

- Web: enlaces Hoy, Próximas y Completadas sobre la barra de listas (`/views/:kind`); la Entrada primero con 📥 y
  sin «Borrar»; «Procesar entrada» (`/inbox/process`).
- Android: filas de vistas encima de las listas, pantalla `view/[kind]` y pantalla `process`.

## Testing strategy

API (Vitest + PostgreSQL): reglas de la Entrada, reparación, filtros y orden de cada vista, paginación, aislamiento
entre usuarios y validación. Shared: árbol con la Entrada primero. Web (Testing Library): vistas, Deshacer, Entrada
y procesamiento. Mobile: secciones de las vistas (lógica pura).
