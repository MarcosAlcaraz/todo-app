# Design — mvp-auth

Fuente: ADR-003 (sesiones y tokens en base, argon2id), ADR-002 (mismo origen, `/api/v1`), ADR-005
(migraciones al arrancar), `docs/architecture.md` §3 (modelo de datos) y §4 (Turnstile).

## Alcance

API: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/token`,
`POST /auth/refresh`, `GET /me`, guardia `/admin/*` y admin inicial. Web: formularios de registro e
inicio de sesión. El panel admin (UI) no entra aquí (`mvp-admin-panel`).

## Modelo de datos (Drizzle, una migración)

- `users`: `id` uuid, `username` único (`^[a-z0-9._]{3,32}$`), `password_hash`, `role` (`user`/`admin`),
  `status` (`active`/`disabled`), `must_change_password`, `temp_password_expires_at`,
  `welcome_dismissed_at`, `created_at`, `last_access_at`. Se crean ya las columnas que usarán
  changes posteriores para no regenerar la tabla.
- `sessions`: `id`, `user_id` (FK cascade), `kind` (`web`/`admin`/`mobile`), `token_hash`,
  `expires_at`, `last_used_at`.
- `refresh_tokens`: `id`, `session_id` (FK cascade), `family_id`, `token_hash`, `expires_at`, `used_at`.
- `login_throttle`: `username` (PK), `failures`, `window_started_at`, `locked_until`.

## Decisiones de diseño

- **Config** (`src/config.ts`): lee `DATABASE_URL`, `SESSION_SECRET`, `TOKEN_SECRET`, `ADMIN_USERNAME`,
  `ADMIN_PASSWORD`, `TURNSTILE_SECRET_KEY` (opcional), `PUBLIC_ORIGINS` (opcional, lista separada por
  comas; por defecto `http://localhost:5173,http://localhost:5174`). Valida al arrancar; `buildApp`
  recibe la config y la base inyectadas para que las pruebas usen `app.inject()`.
- **Política de contraseña (RN-002/A-008)**: 10–128 caracteres y no estar en la lista de las 10 000
  más comunes (archivo estático `apps/api/src/modules/auth/common-passwords.txt`). Incumplir ⇒ 422.
- **Orden de validación en register**: Turnstile (400) → forma del cuerpo/política (422) → usuario
  existente (409). Turnstile sin `TURNSTILE_SECRET_KEY` se omite con aviso en el log (A-033); con
  clave y token ausente o inválido ⇒ 400. La verificación usa `fetch` a siteverify, inyectable en pruebas.
- **Hash**: paquete `argon2` (argon2id, parámetros OWASP). Secretos de sesión/token: 32 bytes
  aleatorios, se guarda HMAC-SHA256 con `TOKEN_SECRET`.
- **Cookie web**: `todo_session`, `HttpOnly; Secure; SameSite=Lax; Path=/`, firmada con
  `SESSION_SECRET` (`@fastify/cookie`), 30 días deslizantes (renovación máx. 1/hora).
  `todo_admin_session` queda reservada para `mvp-admin-panel`; `login` solo emite la web.
- **Origin (A-016)**: hook que, en métodos que cambian estado y con cookie de sesión presente,
  exige `Origin` ∈ `PUBLIC_ORIGINS`; si no, 403. No aplica a `token`/`refresh` (sin cookie).
- **Login**: 401 genérico (`invalid_credentials`) para usuario inexistente o clave incorrecta (se hace
  un hash falso para igualar tiempo). Throttle por usuario normalizado: 5 fallos en 15 min ⇒
  bloqueo 15 min ⇒ 429 con `Retry-After`; un éxito reinicia el contador. Usuario `disabled` ⇒ 403.
- **Móvil**: `/auth/token` crea sesión `mobile`, devuelve acceso opaco (15 min) y refresh (30 días).
  `/auth/refresh` marca `used_at`, emite acceso+refresh nuevos en la misma `family_id`; reutilizar uno
  usado revoca la sesión (familia) y responde 401.
- **Autenticación por petición**: plugin `authenticate` resuelve cookie o `Authorization: Bearer`
  contra la base (sesión + usuario en una consulta); expirada/revocada/usuario deshabilitado ⇒ 401.
  Decora `request.user`. `requireRole('admin')` ⇒ 403 para `user`.
- **Logout**: borra la fila de sesión y limpia la cookie; `GET /me` posterior ⇒ 401.
- **Admin inicial (A-013)**: al arrancar (`server.ts`, tras migraciones), si no existe ningún usuario
  `admin` y hay `ADMIN_USERNAME` y `ADMIN_PASSWORD`, se crea con rol `admin`; idempotente. La clave
  también debe cumplir la política, si no la API no arranca con mensaje claro.
- **Rutas admin**: `/api/v1/admin/*` se registra como plugin con `requireRole('admin')`; sin rutas de
  negocio aún, un `GET /admin/ping` mínimo sirve de ancla verificable y lo reutiliza `mvp-admin-panel`.
- **Web**: pantallas `/register` y `/login` (react-router, TanStack Query, textos solo vía i18n es/en),
  tras registrarse entra a `/` (la lista de tareas la construye `mvp-lists-tasks`; aquí un contenedor
  de ruta protegida con marcador accesible `data-testid="task-list-home"`). Widget Turnstile con la
  clave pública `VITE_TURNSTILE_SITE_KEY` (claves de prueba en local, D-007); sin clave, se omite.
- **Pruebas con base**: Vitest de integración con `DATABASE_URL`; usan un esquema aislado por archivo
  y se saltan con aviso sin base (architecture §8).

## Riesgos

Hash argon2 lento en pruebas: parámetros reducidos solo cuando `NODE_ENV=test`.
