# mvp-foundation

**Objetivo:** Esqueleto del monorepo (api Fastify, web y admin con React + Vite, paquete shared), Docker Compose con PostgreSQL, endpoint de salud, CI e interfaz en español e inglés.

## User Stories

- **US 10.1 — Monorepo, Docker Compose, endpoint de salud y CI** (Full-Stack Developer)
  1. Dado el repositorio clonado, cuando se ejecuta `docker compose up -d`, entonces la API y PostgreSQL quedan arriba y `GET /api/v1/health` responde 200 con `{"status":"ok"}`.
  2. Dado el monorepo instalado con `pnpm install`, cuando se ejecutan `pnpm lint`, `pnpm build` y `pnpm test`, entonces los tres terminan con código 0.
  3. Dado la web de usuario y el panel de admin en modo desarrollo, cuando se abren en el navegador, entonces cada una muestra su pantalla inicial sin errores en consola.
- **US 10.2 — Interfaz en español e inglés** (Front-end Developer)
  1. Dado un navegador con idioma inglés que abre la app por primera vez, cuando carga la pantalla inicial, entonces la interfaz aparece en inglés.
  2. Dado un navegador con un idioma distinto de español e inglés, cuando abre la app por primera vez, entonces la interfaz aparece en español.
  3. Dado la app abierta en español, cuando el usuario elige English en el selector de idioma, entonces todos los textos cambian a inglés sin recargar y la elección se conserva al volver a abrir la app.
  4. Dado los catálogos de traducción de la web y del panel de admin, cuando se ejecuta la prueba de catálogos, entonces cada clave existe en `es` y en `en`.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 01).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
