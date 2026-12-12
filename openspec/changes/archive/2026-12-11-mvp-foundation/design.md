# Design — mvp-foundation

Completa el esqueleto que dejó el architect (P2). Contexto: `docs/architecture.md`, ADR-001, ADR-002,
ADR-005, ADR-006 y ADR-007. No agrega decisiones nuevas de largo alcance: concreta lo que falta
para cumplir US 10.1 y US 10.2.

## Alcance

El esqueleto ya compila, lintea y corre pruebas. Faltan: el endpoint de salud, la imagen y el
Compose de desarrollo, la i18n de web y admin, las pruebas e2e de las pantallas iniciales y el CI
completo (lint, build, test y e2e).

## Componentes

### API: salud (`apps/api/src/modules/health/`)

- Plugin Fastify `routes.ts` registrado en `buildApp()` bajo `API_PREFIX`: `GET /api/v1/health` →
  200 `{"status":"ok"}`. No consulta la base: es liveness. La readiness con base llega con `mvp-auth`.
- `server.ts` conserva su contrato (`PORT`/`HOST`). Las migraciones al arranque (ADR-005) las agrega
  el change que traiga el primer esquema; este change no crea tablas.

### Docker Compose de desarrollo

- `apps/api/Dockerfile`: multi-stage (node:22-alpine), `pnpm install --frozen-lockfile`, build de
  `@todo/shared` y `@todo/api`, usuario no root `node`, `CMD node dist/server.js`.
- `docker-compose.yml`: `db` (postgres:16, volumen nombrado, healthcheck `pg_isready`, puerto
  `127.0.0.1:5432`) y `api` (build del Dockerfile, `depends_on: db: condition: service_healthy`,
  puerto `127.0.0.1:3000`, healthcheck contra `/api/v1/health`). Credenciales por variables de
  entorno; `.env.example` lista `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`
  con valores de desarrollo obvios, nunca secretos reales.
- `tests/compose-health.sh`: `docker compose up -d --build --wait`, sondea `GET /api/v1/health` hasta
  200 con `{"status":"ok"}` y baja el stack al terminar (trap). Sale distinto de 0 si falla.

### i18n (`packages/shared` + cada frontend)

- `packages/shared`: `LOCALE_STORAGE_KEY = 'todo.locale'` y `resolveLocale(stored, languages)`
  (función pura): un `stored` válido gana; si no, el primer idioma de `languages` que empiece por
  `en` da `en`; cualquier otro caso da `es` (`DEFAULT_LOCALE`). Una sola implementación para web y admin.
- Cada app (`apps/web`, `apps/admin`): `src/i18n/{es,en}.json`, `src/i18n/index.ts` (inicializa
  `i18next` + `react-i18next` con `lng = resolveLocale(localStorage, navigator.languages)`,
  `fallbackLng = 'es'`) y `LanguageSelector` (`<select>` con etiqueta traducida) que llama
  `i18n.changeLanguage`, guarda en `localStorage` y actualiza `document.documentElement.lang`.
  Toda cadena visible sale de los catálogos (ADR-007).
- Pantalla inicial de cada app: título, texto de bienvenida y selector. Sin router todavía
  (react-router llega con `mvp-auth`).
- `src/i18n/catalogs.test.ts` por app: aplana las claves de `es.json` y `en.json` y exige conjuntos idénticos.

### e2e

- `e2e/web/i18n.spec.ts`: `test.use({ locale })` con `en-US` y `fr-FR`; verifica idioma inicial, cambio
  con el selector sin recarga (marca en `window` que sobrevive) y persistencia tras `page.reload()`;
  y que no hay `console.error` ni `pageerror` (AC-10.1.3).
- `e2e/admin/home.spec.ts`: pantalla inicial del admin sin errores de consola y selector funcional.

### CI

`.github/workflows/ci.yml` conserva el job `check` (lint, build, test) y agrega `e2e` (Chromium, proyectos
`web-desktop` y `admin-desktop`) y `compose` (`bash tests/compose-health.sh`).

## Decisiones

- Health es liveness sin base: la API arranca sin depender de PostgreSQL hasta que exista un esquema.
- `resolveLocale` vive en `packages/shared` para no duplicarla (ADR-001).
- No se añaden react-router, TanStack Query ni vite-plugin-pwa: ADR-007 dice que cada dependencia
  entra en el change que la necesita. Solo `i18next` y `react-i18next` (versión exacta) en web y admin.

## Testing strategy

Presupuesto del change: ≤ 24 pruebas. API 2 (health, 404). shared 4 (guardado válido, `en-*`, otro
idioma, guardado inválido). Web 5 (render, cambio de idioma, persistencia, paridad, `lang`).
Admin 4. e2e 5.
