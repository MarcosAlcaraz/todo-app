# Design: shared-lists

## Modelo de datos (migración `0013_shared_lists`, solo añade)

```text
users
  + email_enc   text NULL      -- cifrado ADR-004 (AAD users.email_enc:<id>)
  + email_hash  text NULL      -- HMAC-SHA256(lower(trim(email)), clave derivada de DATA_ENCRYPTION_KEY)
  unique index users_email_hash_uq on (email_hash) where email_hash is not null

list_members                    -- solo invitados; el propietario sigue siendo lists.user_id
  list_id      uuid  FK lists  ON DELETE CASCADE
  user_id      uuid  FK users  ON DELETE CASCADE
  invited_by   uuid  FK users  ON DELETE SET NULL
  accepted_at  timestamptz NULL  -- NULL = invitación pendiente (no da acceso)
  position     text NULL         -- orden propio en la barra lateral del miembro
  archived_at  timestamptz NULL  -- archivo propio del miembro
  created_at   timestamptz default now()
  PK (list_id, user_id); index (user_id, accepted_at)

tasks
  + assignee_id uuid NULL FK users ON DELETE SET NULL
  index tasks_assignee_due_idx on (assignee_id, due_date) where completed_at is null
```

- `tasks.user_id` pasa a significar **creador**. El acceso ya no se decide con él, sino con la lista.
- La huella del correo usa una subclave HKDF (`info = "email-index"`) de `DATA_ENCRYPTION_KEY`. Así no hace falta una
  variable nueva en `.env` y no se reutiliza la misma clave para cifrar y para el índice.
- La Entrada (`lists.inbox`) no se comparte nunca: `POST /lists/:id/members` responde 422 `inbox_not_shareable`.
- Sublistas: una lista compartida no puede tener `parent_id` para el miembro (se muestra en el nivel superior). Si el
  propietario la anida, para él sigue anidada.

## Control de acceso (el punto crítico)

Un único módulo `apps/api/src/lib/access.ts`:

```ts
type ListRole = 'owner' | 'member';
listAccess(db, userId, listId): Promise<ListRole | null>        // null → 404
accessibleListIds(userId): SQL                                   // subconsulta para WHERE list_id IN (...)
taskAccess(db, userId, taskId): Promise<{ task, role } | null>   // por task.list_id
```

- `accessibleListIds` = listas con `user_id = me` ∪ `list_members` con `user_id = me AND accepted_at IS NOT NULL`.
- Todos los repositorios de `lists`, `tasks`, `subtasks`, `reminders`, `tags` (asignación en `task_tags`) y la vista
  `views/:kind` sustituyen `eq(x.userId, userId)` por `inArray(x.listId, accessibleListIds(userId))` o por
  `taskAccess`. Hay unas 45 apariciones; la tarea 2.1 las enumera con `grep` y ninguna queda sin revisar.
- Excepciones que siguen siendo por usuario: `reminders` (personales), `task_tags` y `tags` (personales: la tarea
  compartida muestra solo mis etiquetas), `focus_sessions`, `push_subscriptions`, `sessions`, export.
- Operaciones solo del propietario: `PATCH /lists/:id` (nombre, color, padre, vista, reutilizable),
  `DELETE /lists/:id`, `POST /lists/:id/reset`, invitar, quitar a un miembro. Un miembro recibe 404, como si no
  existiera (C5.3), salvo `PATCH /lists/:id` con solo `position` o `archived`, que se guarda en su fila de
  `list_members`.
- Prueba transversal (C9.1): un test recorre cada ruta con `:id` como usuario ajeno y exige 404.

## API (`/api/v1`)

| Método y ruta | Quién | Cuerpo y respuesta |
|---|---|---|
| `PATCH /me/preferences` | yo | `+ email: string \| null` · 409 `email_taken`, 422 `email_invalid` |
| `GET /lists` | yo | cada lista añade `role`, `shared: boolean`, `memberCount` |
| `GET /lists/:id/members` | miembro | `[{ userId, username, email?, role, status: 'accepted' \| 'pending' }]`; pendientes solo para el propietario |
| `POST /lists/:id/members` | propietario | `{ identifier }` (correo o usuario exacto) · 201, 404 `user_not_found`, 409 `already_member`, 422 `cannot_invite_self` / `inbox_not_shareable` / `members_limit`, 429 |
| `DELETE /lists/:id/members/:userId` | propietario, o yo para salir | 204; desasigna las tareas de ese usuario en la lista |
| `GET /me/invitations` | yo | `[{ listId, listName, invitedBy: { username } , createdAt }]` |
| `POST /me/invitations/:listId/accept` | invitado | 204 |
| `POST /me/invitations/:listId/decline` | invitado | 204 (borra la fila) |
| `PATCH /tasks/:id` | miembro | `+ assigneeId: uuid \| null` · 422 `assignee_not_member` |
| `GET /views/assigned` | yo | tareas pendientes con `assignee_id = me` en listas accesibles |

- Las tareas devueltas añaden `assignee: { id, username, initials } | null`.
- `email` de otros miembros solo se expone dentro de `GET /lists/:id/members` de una lista a la que pertenezco.
- Hoy y Próximas: en listas compartidas solo entran las tareas con `assignee_id = me`; en las mías, todas (como hoy).
- Borrado de usuario por el admin (C8): en una transacción, antes del `DELETE users`, `UPDATE tasks SET user_id =
  lists.user_id` para las tareas del usuario en listas que no son suyas. `GET /admin/users/:id` añade
  `sharedListsOwned` y `membersAffected` para el aviso.

## Web (`apps/web`)

- **Cuenta:** campo «Correo» (opcional) con su validación y error `email_taken`.
- **Barra lateral:** icono de lista compartida; insignia con el número de invitaciones; panel «Invitaciones» con
  Aceptar / Rechazar.
- **Opciones de lista → «Compartir»** (solo propietario): campo correo o usuario + lista de miembros (aceptados,
  pendientes) con «Quitar» / «Cancelar invitación». Para un miembro: lista de miembros y «Salir de la lista».
- **Detalle de tarea (modal):** sección «Asignar» visible solo si `memberCount ≥ 1` aceptado. Combobox accesible
  (`role="combobox"`, `aria-expanded`, lista con `role="option"`) que filtra en el cliente por `username` o `email`
  sobre `GET /lists/:id/members` (máximo 21 personas, no hace falta paginar). Opción «Quitar asignación».
- **Fila de tarea:** chip con las iniciales del asignado (título con el usuario).
- **Vista «Asignadas a mí»** en el grupo de vistas inteligentes.
- **Actualización:** `refetch` al enfocar la ventana y cada 30 s mientras hay una lista compartida abierta.
- Textos solo en `src/i18n/{es,en}.json`. Componentes nuevos con `@ds/ui`.

## App Android (`apps/mobile`)

- Mismas funciones que la web: correo en Cuenta, invitaciones (pantalla + insignia), compartir y miembros desde la
  pulsación larga de la lista, «Asignar» con buscador en el detalle de tarea, iniciales en la fila, vista «Asignadas a
  mí», refresco al volver a primer plano y cada 30 s con la lista abierta.
- Los recordatorios locales siguen leyendo solo los míos: sin cambios en la tarea en segundo plano.
- Versión `0.14.0` y release `mobile-v0.14.0` al final (`bash scripts/build-apk.sh --release`).
- **Compatibilidad:** la v0.13.x ya instalada recibirá las listas compartidas aceptadas en `GET /lists` y las tareas
  con campos nuevos; los campos son añadidos, así que no se rompe. Las opciones de propietario (renombrar, borrar)
  fallarán con 404 en una lista ajena, y la app ya muestra ese error.

## Riesgos

- **Fuga entre usuarios** si una consulta queda con el filtro antiguo o con ninguno. Mitigación: módulo único, test
  transversal C9.1 y revisión con `grep` en la tarea 2.1.
- **Enumeración de cuentas** con la invitación (404 vs 201). Aceptado: el servidor es privado y la búsqueda es exacta,
  con límite de 30 por hora.
- **Correo sin verificar** (no hay SMTP): una errata invita a otra persona. Mitigación: la invitación muestra el
  usuario de destino antes de enviarla y requiere aceptación.

## Testing strategy

Presupuesto del change: hasta 40 tests (supera el tope estándar de 30 por ser transversal a la seguridad).
API ~22 (acceso por ruta, invitaciones, asignación, borrado de usuario, correo cifrado), web ~10 (Compartir,
Invitaciones, Asignar visible/oculto, combobox), móvil ~6, e2e 2 (C6.1, C6.2).
