# Arquitectura — todo-app (MVP)

> Visión general de cómo está construida la app. Las decisiones de largo alcance están en
> `docs/adrs/`, y cada cambio especificado en `openspec/changes/`. Los identificadores como `A-015`,
> `D-014` o `RNF-001` son los supuestos, decisiones y requisitos de la especificación original.

## 1. Contexto

App de tareas multiusuario estilo Microsoft To Do (A-003), de registro abierto (RN-001), con una
web PWA para usuarios, un panel de administrador separado y una API pensada también para una app
móvil (tokens de acceso + refresh, RN-004; app Android en `apps/mobile`). Proyecto de Fernando
Alcaraz, repo público MIT (A-007). Corre con Docker Compose en cualquier servidor (A-002, A-033);
opcionalmente se publica en internet con Cloudflare Tunnel, Access y Turnstile (A-005, D-014).

```
                 ┌──────────── Cloudflare (opcional: Tunnel, Access, Turnstile, WAF) ───────────┐
navegador ──────►│ tareas.example.com                    tareas-admin.example.com (Access)       │
                 └───────────────┬──────────────────────────────────┬───────────────────────────┘
                                 ▼                                  ▼
                        ┌───────────────── proxy (Caddy, prod) ─────────────────┐
                        │ /        → web (estáticos PWA)   /      → admin (estáticos)│
                        │ /api/*   → api                   /api/* → api          │
                        └──────────────────────┬───────────────────────────────────┘
                                               ▼
                         api (Fastify, Node 22) ── programador de recordatorios ──► Web Push (FCM/APNs/Mozilla)
                                               │
                                               ▼
                                 PostgreSQL 16 ◄── backup (pg_dump comprimido + cifrado, 10 copias; restaurable desde el admin)
```

## 2. Componentes y fronteras

Monorepo pnpm (ADR-001):

| Ruta | Qué es | Frontera |
|---|---|---|
| `apps/api` | API REST Fastify bajo `/api/v1` (ADR-002) | Única dueña de la base. Toda lógica de negocio, autorización, cifrado de datos (ADR-004) y el programador de recordatorios viven aquí. |
| `apps/api/src/db` + `apps/api/drizzle` | Esquema Drizzle y migraciones SQL generadas (ADR-005) | Solo la API los importa. |
| `apps/web` | SPA React + Vite, PWA (vite-plugin-pwa en `mvp-pwa-reminders`) | Habla solo con `/api/v1` del mismo origen con cookie de sesión. Nunca guarda datos de tareas fuera de la sesión (sin offline de datos: solo pantalla de sin conexión, AC-60.2.2). |
| `apps/admin` | SPA React + Vite del panel de admin | Origen propio; `/api` del subdominio admin enruta a la misma API con cookie propia del admin (A-015). Solo ve datos de cuenta (A-020). |
| `packages/shared` | Constantes y tipos de contrato (prefijo de API, idiomas, DTOs, paleta de etiquetas) | Sin dependencias de runtime de Node ni del DOM; lo consumen los tres apps. |
| `e2e/web`, `e2e/admin` | Suites Playwright | Contra los servidores de desarrollo (5183/5174) con la API en 3000. |

Reglas de dependencia: `apps/*` → `packages/shared`; nunca `apps/web` ↔ `apps/admin` ni frontends → `apps/api`.
El contrato HTTP se documenta en `packages/shared` (tipos de request/response) y en las specs de OpenSpec de cada change.

### Organización interna de la API

- `src/app.ts` — `buildApp()`: construye Fastify sin escuchar (las pruebas usan `app.inject()`).
- `src/server.ts` — carga y valida configuración, aplica migraciones, crea el admin inicial y escucha.
- `src/config.ts` (lo crea `mvp-foundation`/`mvp-auth`) — lee y valida variables de entorno al arrancar; falta o valor inválido ⇒ la API no arranca con mensaje claro (AC-30.6.5).
- `src/modules/<dominio>/` — un plugin Fastify por dominio (`health`, `auth`, `lists`, `tasks`, `subtasks`, `tags`, `push`, `admin`, `users`) con `routes.ts`, `service.ts`, `repository.ts` y esquemas JSON (validación de Fastify con TypeBox o JSON Schema).
- `src/lib/crypto.ts` — cifrado de campos (ADR-004). `src/lib/` para utilidades transversales.
- `src/jobs/reminders.ts` — programador en proceso (ADR-006 §programador).

### Organización interna de los frontends

- `src/App.tsx`, `src/main.tsx`; `src/routes/` (react-router), `src/features/<dominio>/`,
  `src/components/` (UI compartida), `src/i18n/` (catálogos `es.json` y `en.json`, ADR-007),
  `src/api/` (cliente HTTP tipado + TanStack Query).

## 3. Modelo de datos (esbozo)

PostgreSQL 16, ids `uuid` (`gen_random_uuid()`), fechas `timestamptz` en UTC. Columnas `*_enc`
guardan texto del usuario cifrado (ADR-004). Borrados en cascada por FK (A-012, AC-30.3.3, AC-40.1.3).

| Tabla | Columnas clave | Notas |
|---|---|---|
| `users` | `username` (único, `^[a-z0-9._]{3,32}$`, A-011), `password_hash` (argon2id), `role` (`user`/`admin`), `status` (`active`/`disabled`), `must_change_password`, `temp_password_expires_at` (A-018), `welcome_dismissed_at` (D-010), `created_at`, `last_access_at` (A-021) | Sin correo, IP ni user agent. |
| `sessions` | `user_id`, `kind` (`web`/`admin`/`mobile`), `token_hash`, `expires_at`, `last_used_at` | Sesión web y admin por cookie; móvil: token de acceso opaco (15 min) ligado a la sesión (ADR-003). |
| `refresh_tokens` | `session_id`, `token_hash`, `expires_at`, `used_at`, `family_id` | Rotación; reutilizar uno ya usado revoca la familia. |
| `login_throttle` | `username`, `failures`, `window_started_at`, `locked_until` | 5 fallos / 15 min ⇒ 15 min de bloqueo (A-010), aunque el usuario no exista (no revela existencia). |
| `lists` | `user_id`, `name_enc`, `view_mode` (`free`/`tag`/`star`, D-005), `position`, `created_at` | Lista inicial `Tareas` al registrarse (AC-30.1.1, D-009). |
| `tasks` | `list_id`, `user_id`, `title_enc`, `notes_enc`, `starred`, `completed_at`, `position` (texto, índice fraccionario), `created_at`, `updated_at` | `user_id` desnormalizado para filtrar por dueño en cada consulta. Completar no cambia `position` (AC-30.2.5). |
| `subtasks` | `task_id`, `title_enc`, `completed`, `position` | Un nivel (D-008). |
| `tags` | `user_id`, `name_enc`, `color` (índice de la paleta fija de 12, D-003) | |
| `task_tags` | `task_id`, `tag_id` (PK compuesta) | Varias etiquetas por tarea (A-004). |
| `reminders` | `task_id` (único, D-006), `remind_at` (UTC), `time_zone`, `status` (`pending`/`sent`/`missed`/`cancelled`), `sent_at` | |
| `push_subscriptions` | `user_id`, `endpoint` (único), `p256dh`, `auth`, `created_at` | Máx. 10 por usuario (D-013). |

Cuotas por usuario de D-013 se validan en la capa de servicio (422).
Orden libre: índice fraccionario en `position`; mover una tarea solo reescribe su `position` (AC-40.3.2).
Agrupar no toca `position` (RN-012).

## 4. Puntos de integración

| Integración | Dónde | Opcional | Notas |
|---|---|---|---|
| Cloudflare Turnstile | `POST /api/v1/auth/register` verifica el token con `TURNSTILE_SECRET_KEY` | Sí (A-033): sin claves se desactiva y la API lo avisa en el log de arranque (AC-70.2.3) | Local/CI con claves de prueba públicas (D-007). |
| Web Push (VAPID) | Programador de la API → servicios push del navegador (D-012) | No | Librería `web-push`; 404/410 ⇒ borrar suscripción (AC-60.3.4). |
| Cloudflare Tunnel | Servicio `cloudflared` del compose de producción → proxy | Sí: sin `CLOUDFLARE_TUNNEL_TOKEN` no arranca (AC-70.2.2) | |
| Cloudflare Access / WAF | Configuración en Cloudflare, no en el código | Sí | Documentado en el README de despliegue (AC-70.1.4). |

## 5. Cómo se cumple cada requerimiento no funcional

`handoff.json` no trae `nfr[]` medibles contra el despliegue; los RNF del PRD y los supuestos de seguridad se cumplen así:

| Requerimiento | Cómo |
|---|---|
| RNF-001 HTTPS, cookies Secure, CSP y HSTS | TLS lo termina Cloudflare; cookies `HttpOnly; Secure; SameSite=Lax` (AC-20.2.1); `@fastify/helmet` en la API y cabeceras CSP/HSTS en el proxy Caddy para web y admin. En local sin HTTPS, `Secure` se mantiene (los navegadores aceptan cookies `Secure` en `http://localhost`). |
| RNF-002 / SEG-001 sin secretos en el repo | Todo por variables de entorno (A-032), `.env.example` sin valores, `.env` ignorado; `scripts/setup-env.sh` genera secretos (AC-70.2.1); escaneo de secretos en G-verify. |
| RNF-003 rate limiting | Cloudflare en producción + `login_throttle` en la API (A-010) + `@fastify/rate-limit` global moderado. |
| RNF-004 ambiente | `local` con Docker Compose; producción en el servidor de cada instancia con `docker-compose.prod.yml` (ADR-006). |
| A-014 revocación inmediata | Sesiones y tokens opacos validados contra PostgreSQL en cada petición (ADR-003). |
| A-016 CSRF | `SameSite=Lax` + verificación de `Origin` en métodos que cambian estado. |
| A-021 privacidad de logs | Logger de Fastify (pino) a stdout con `redact` de `authorization`, `cookie`, `set-cookie` y sin cuerpos; Docker rota 10 MB × 3. |
| A-034 / RN-019 cifrado en reposo | AES-256-GCM a nivel de aplicación (ADR-004); respaldos cifrados con `BACKUP_ENCRYPTION_KEY`. |
| D-019 accesibilidad y tema | WCAG 2.1 AA, `prefers-color-scheme`, alternativa de teclado al arrastre. |
| A-028 navegadores | Playwright: Chromium escritorio, Pixel (Chromium) e iPhone (WebKit) emulados con touch. |

## 6. Ambientes (de `deployment`)

`deployment.provider = local`, `environments = [local]`, `iac = docker-compose` (A-002, A-033).

| Ambiente | Cómo corre | Quién |
|---|---|---|
| Desarrollo | `docker compose up -d` (API + PostgreSQL, publicado solo en `127.0.0.1`, D-011) y `pnpm dev` para web (5183) y admin (5174) con proxy de `/api` a 3000 | `mvp-foundation` crea `docker-compose.yml` |
| `local` (G-deploy) | `docker compose -f docker-compose.prod.yml up -d --build` sin Cloudflare: `http://localhost` | `mvp-production` |
| Producción | El mismo compose en el servidor de quien instala, opcionalmente con Cloudflare Tunnel, Access y Turnstile | Quien opera la instancia, con la guía del README |

## 7. Domain Map

Lo usan los implementadores para saber dónde escribe cada perfil.

- `frontend_paths`: `apps/web/src`, `apps/web/public`, `apps/web/index.html`, `apps/admin/src`, `apps/admin/public`, `apps/admin/index.html`
- `backend_paths`: `apps/api/src` (excepto `apps/api/src/db`), `packages/shared/src`
- `database_paths`: `apps/api/src/db`, `apps/api/drizzle`, `apps/api/drizzle.config.ts`
- `test_frontend_paths`: `apps/web/src/**/*.test.tsx`, `apps/admin/src/**/*.test.tsx`, `e2e/web`, `e2e/admin`
- `test_backend_paths`: `apps/api/test`, `packages/shared/test`
- `config_paths`: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `vitest.config.ts`, `vitest.setup.frontend.ts`, `playwright.config.ts`, `.env.example`, `.nvmrc`, `.github/workflows`, `docker-compose*.yml`, `docker/`, `apps/*/package.json`, `apps/*/tsconfig*.json`, `apps/*/vite.config.ts`

## 8. Pruebas

- **Unitarias / integración**: Vitest (un `vitest run` en la raíz corre los proyectos `api`, `shared`, `web`, `admin`, `mobile`). Componentes con Testing Library en jsdom.
- **Integración con base real**: las pruebas de la API que tocan PostgreSQL usan `DATABASE_URL` de un contenedor (`docker compose up -d db`) y aplican migraciones en un esquema/base de prueba; se saltan con aviso si no hay base (el CI de cada change que las necesite añade el servicio `postgres:16`).
- **e2e**: Playwright (`pnpm e2e`), proyectos `web-desktop`, `web-mobile-chromium`, `web-mobile-webkit`, `admin-desktop` (A-028). Requiere `pnpm exec playwright install` una vez.
- **App Android**: la lógica (servidor, cliente API, sesión) se prueba con Vitest en Node (proyecto `mobile`); la UI con typecheck y `expo export` en CI.

## 9. ADRs

| ADR | Decisión |
|---|---|
| [ADR-001](adrs/ADR-001-pnpm-monorepo-layout.md) | Monorepo pnpm con `apps/api`, `apps/web`, `apps/admin`, `packages/shared` |
| [ADR-002](adrs/ADR-002-same-origin-rest-api.md) | API REST Fastify bajo `/api/v1`, mismo origen para web y admin vía proxy |
| [ADR-003](adrs/ADR-003-db-backed-sessions-and-tokens.md) | Sesiones y tokens opacos validados contra la base; argon2id |
| [ADR-004](adrs/ADR-004-app-level-field-encryption.md) | Cifrado autenticado AES-256-GCM de campos de texto del usuario en la API |
| [ADR-005](adrs/ADR-005-drizzle-migrations-at-startup.md) | Drizzle con migraciones SQL versionadas aplicadas al arrancar la API |
| [ADR-006](adrs/ADR-006-compose-topology.md) | Topología Docker Compose: proxy Caddy, cloudflared opcional, respaldos cifrados, programador en proceso |
| [ADR-007](adrs/ADR-007-frontend-stack.md) | Frontends: React Router, TanStack Query, react-i18next, vite-plugin-pwa |
