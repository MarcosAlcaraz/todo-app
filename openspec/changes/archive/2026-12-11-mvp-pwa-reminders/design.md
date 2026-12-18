# Design — mvp-pwa-reminders

Contexto: `docs/architecture.md` §2–4 (tablas `reminders` y `push_subscriptions`, integración Web Push),
ADR-004 (cifrado de campos), ADR-005 (migraciones), ADR-006 (programador en proceso, 30 s, bloqueo
advisory), ADR-007 (vite-plugin-pwa en `apps/web`; el admin no es PWA). Decisiones del handoff:
D-006 (un recordatorio por tarea, UTC + zona del navegador), D-012 (el título viaja en el payload cifrado
de Web Push), D-013 (máx. 10 suscripciones por usuario), D-017 (revisión cada 30 s, envío a todas las
suscripciones del usuario, vencidos de las últimas 24 h, el resto «no enviado», tocar la notificación
abre la tarea). Depende de `mvp-lists-tasks` (tareas, `crypto.ts`, `TasksPanel`).
Este change **no** guarda datos de tareas sin conexión: solo la pantalla de sin conexión (arquitectura §2).

## Modelo de datos (database)

`apps/api/src/db/schema.ts` agrega dos tablas y una migración generada con `pnpm db:generate` (0003):

| Tabla | Columnas |
|---|---|
| `reminders` | `id` uuid pk; `task_id` uuid FK → `tasks` ON DELETE CASCADE, **único** (D-006); `user_id` uuid FK → `users` ON DELETE CASCADE (desnormalizado); `remind_at` timestamptz not null (UTC); `time_zone` text not null (IANA, p. ej. `America/Mexico_City`); `status` enum `reminder_status` (`pending`/`sent`/`missed`/`cancelled`) default `pending`; `sent_at` timestamptz null; `created_at` |
| `push_subscriptions` | `id` uuid pk; `user_id` uuid FK → `users` ON DELETE CASCADE; `endpoint` text not null **único**; `p256dh` text not null; `auth` text not null; `created_at` |

Índices: `reminders (status, remind_at)` (consulta del programador) y `push_subscriptions (user_id)`.
Borrar la tarea, su lista o el usuario borra el recordatorio por cascada de FK (parte de AC-60.3.5).
`endpoint`, `p256dh` y `auth` no son texto del usuario: van en claro (el `auth` es un secreto de
suscripción, pero la tabla no se expone por ninguna ruta).

## API (backend) — todas con `authenticate`, JSON, errores `{ error, message }`

Configuración (`config.ts`): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (ya listadas en
`.env.example`), opcionales **juntas**: si faltan, Web Push queda desactivado (la API arranca, el programador
no corre, `GET /push/vapid-public-key` responde 503 `push_disabled`); si hay solo algunas, la API no arranca
con mensaje claro. Nunca se imprime el valor de la clave privada.

Plugin `apps/api/src/modules/push/`:

| Método y ruta | Respuesta |
|---|---|
| `GET /push/vapid-public-key` | 200 `{ publicKey }`; 503 `push_disabled` sin configuración |
| `POST /push/subscriptions` `{ endpoint, keys: { p256dh, auth } }` | 201 `{ subscription: { id, endpoint, createdAt } }`; `endpoint` debe ser una URL `https:` (≤ 2048), `keys` cadenas base64url no vacías, si no 422; si el `endpoint` ya existe se reasigna al usuario actual y se actualizan las claves (200); más de 10 por usuario 422 `quota_exceeded` |
| `DELETE /push/subscriptions` `{ endpoint }` | 204 (solo borra la del usuario; otra ajena o inexistente también 204) |

Plugin `apps/api/src/modules/reminders/` (rutas bajo tareas, mismo patrón que subtareas):

| Método y ruta | Respuesta |
|---|---|
| `PUT /tasks/:id/reminder` `{ remindAt, timeZone }` | 200 `{ task }`; `remindAt` ISO 8601 con zona/UTC y **futuro** (si no 422 `invalid_reminder`), `timeZone` IANA válida (`Intl.supportedValuesOf('timeZone')` o `new Intl.DateTimeFormat(undefined,{timeZone})` sin error); crea o reemplaza el recordatorio de la tarea y lo deja `pending` (borra `sent_at`); tarea completada ⇒ 422 `task_completed` |
| `DELETE /tasks/:id/reminder` | 204 |

`TaskDto` gana `reminder: { remindAt: string; timeZone: string; status: ReminderStatus } | null` (los
recordatorios `cancelled` se devuelven con ese estado; sin fila ⇒ `null`), calculado con `LEFT JOIN` en la
misma consulta de `GET /lists/:id/tasks`, `GET /tasks/:id` y crear/editar tarea. Tarea o recordatorio de
otro usuario o inexistente ⇒ 404 (nunca 403).

**Cancelación (AC-60.3.5).** Completar la tarea (`PATCH /tasks/:id` con `completed: true`) pasa su recordatorio
`pending` a `cancelled` en la misma transacción; borrar la tarea lo borra por cascada. Descompletar la tarea no
reactiva el recordatorio (hay que ponerlo de nuevo). El programador además filtra por `tasks.completed_at IS NULL`.

## Programador (backend)

`apps/api/src/jobs/reminders.ts` (ADR-006): `runReminderTick({ db, cipher, sender, now, log })` exportada para
pruebas y `startReminderScheduler(deps)` que la llama cada 30 s con `setInterval` (`unref()`), se detiene en
`onClose` y se inicia en `server.ts` solo si hay VAPID. Cada tick corre dentro de una transacción con
`pg_try_advisory_xact_lock(<constante>)`: si no obtiene el bloqueo, no hace nada.

Por tick:
1. `remind_at < now − 24 h` y `pending` ⇒ `missed` (D-017).
2. Recordatorios `pending` con `remind_at ≤ now`, tarea no completada: cargar título (descifrar con el AAD de
   `tasks.title`) y todas las suscripciones del usuario.
3. Por cada suscripción: `sender.send(subscription, payload)`; payload JSON
   `{ title, taskId, url: "/lists/<listId>?task=<taskId>" }` (D-012, D-017).
   - 404 o 410 ⇒ borrar esa suscripción y no reintentar.
   - Otro error (red, 5xx, 429) ⇒ se registra (sin título ni claves) y esa suscripción se reintenta en el
     siguiente tick mientras el recordatorio siga dentro de las 24 h.
4. Si al menos una entrega tuvo éxito ⇒ `sent` + `sent_at = now`. Sin suscripciones ⇒ sigue `pending` hasta
   enviarse (si el usuario se suscribe antes) o pasar a `missed` a las 24 h.

El `sender` (`createWebPushSender(config)`) envuelve la librería `web-push` (`sendNotification` con
`vapidDetails` = subject + claves; TTL 24 h; payload cifrado por el estándar). Es una interfaz inyectable
(`PushSender`) para que las pruebas no abran red. La firma VAPID se prueba con
`webpush.generateRequestDetails`: la cabecera `Authorization` empieza con `vapid t=` y lleva `k=` con la clave
pública, y el cuerpo va cifrado (`Content-Encoding: aes128gcm`).

## Frontend (web) — PWA

- `apps/web/vite.config.ts`: `vite-plugin-pwa` con `strategies: 'injectManifest'` y `src/sw.ts`;
  `registerType: 'autoUpdate'`; manifiesto (`name`, `short_name`, `start_url: '/'`, `scope: '/'`,
  `display: 'standalone'`, `theme_color`, `background_color`, íconos PNG 192×192 y 512×512 más uno
  `purpose: 'maskable'`), servido como `/manifest.webmanifest`. Íconos en `apps/web/public/icons/` (PNG
  generados una vez y versionados) y `<link rel="manifest">`/`theme-color` en `index.html`.
- `src/sw.ts`: `precacheAndRoute(self.__WB_MANIFEST)` y `NavigationRoute` hacia `index.html` con
  `denylist: [/^\/api\//]`. **No** se cachea nada de `/api` (sin datos sin conexión). Además los manejadores
  `push` (muestra la notificación con el `title` del payload; si el payload no es un JSON válido con `title`, se
  ignora el evento) y `notificationclick` (enfoca una ventana abierta o
  abre `data.url`).
- Sin conexión: `OfflineBanner` en `App.tsx` (`role="status"`, texto en i18n «Sin conexión…») visible cuando
  `navigator.onLine` es falso (eventos `online`/`offline`). Con el shell precacheado, recargar sin red abre la app
  con el aviso en lugar del error del navegador (AC-60.2.2).
- `vite preview` pasa a 4173 (`preview.port` y script `preview`) para no chocar con el dev server; `preview.proxy`
  manda `/api` a `127.0.0.1:3000`. Los Service Workers solo existen en el build, por eso las pruebas de PWA
  corren contra `vite preview`.

## Frontend (web) — recordatorios

- `api/client.ts`: `reminders.set(taskId, { remindAt, timeZone })`, `reminders.remove(taskId)`,
  `push.publicKey()`, `push.subscribe(subscription)`.
- Detalle de la tarea (`features/tasks/`): sección «Recordatorio» con `<input type="datetime-local">`
  etiquetado, botón «Guardar recordatorio» y «Quitar recordatorio»; la fila muestra un ícono/etiqueta accesible
  con la fecha cuando hay uno `pending`. La zona horaria es `Intl.DateTimeFormat().resolvedOptions().timeZone`;
  el valor local se convierte a ISO UTC.
- `features/reminders/push.ts`: `ensurePushSubscription()`:
  1. si `Notification.permission === 'default'`, llama `Notification.requestPermission()` — **solo** aquí, al
     guardar el primer recordatorio, nunca al cargar la app ni al abrir el detalle (AC-60.3.1);
  2. si el permiso es `granted`: `navigator.serviceWorker.ready`, `pushManager.getSubscription()` o
     `subscribe({ userVisibleOnly: true, applicationServerKey })` con la clave de `GET /push/vapid-public-key`, y
     `POST /push/subscriptions` con `subscription.toJSON()` (AC-60.3.2);
  3. si el permiso es `denied` o el navegador no soporta Push, el recordatorio se guarda igual y se muestra un
     aviso (i18n) de que no llegarán notificaciones.
  El orden en el guardado es: crear el recordatorio por la API y luego `ensurePushSubscription()`; un fallo del
  push no revierte el recordatorio.
- Al tocar la notificación se abre `/lists/:listId?task=:id`; `TasksPanel` abre el detalle de la tarea indicada
  por el parámetro `task` (D-017).
- Textos solo en `i18n/es.json` y `en.json` con las mismas claves (ADR-007). Accesibilidad: etiquetas, teclado,
  foco visible (D-019).

## Pruebas

API: Vitest con PostgreSQL real (`createTestDb`); los scripts `tests/api-db-strict.sh <filtro>` fallan fuerte si
falta la base (no se salta en silencio) para los criterios `cmd` con base de datos (AC-60.3.3 a 60.3.5), con un
`PushSender` falso. Manifiesto: `tests/pwa-manifest.sh` construye la web, la sirve con `vite preview` y comprueba
con `curl` el manifiesto y los íconos (AC-60.2.1). Web: componentes con Testing Library, `fakeApi` y dobles de
`Notification`/`serviceWorker`. E2E: proyecto Playwright `web-pwa` (Chromium escritorio, `http://127.0.0.1:4173`
sobre `vite preview`, API en 3000 con un par VAPID desechable generado en `playwright.config.ts`); los permisos y
`PushManager.subscribe` se simulan con `addInitScript` porque Chromium headless no habla con FCM, pero la
petición `POST /api/v1/push/subscriptions` es real y se comprueba contra la API.

## Decisiones

1. Web Push opcional por configuración (A-033: cualquiera corre su instancia): sin VAPID no hay programador.
2. Un recordatorio fallido por error transitorio se reintenta en cada tick dentro de las 24 h (no se marca
   enviado); 404/410 borra la suscripción sin reintento (AC-60.3.4).
3. Completar cancela el recordatorio y descompletar no lo reactiva; borrar la tarea lo borra por cascada.
4. `remindAt` debe ser futuro al fijarlo; el recordatorio de una tarea completada no se puede crear (422).
5. Las pruebas de PWA corren contra el build (`vite preview` 4173), no contra el dev server, porque el Service
   Worker solo se registra en producción; el servidor de e2e de web dev (5173) no cambia.
6. El `vapid_subject` y las claves llegan por entorno; `docker-compose.prod.yml` las pasa en `mvp-production`
   (fuera de este change).
