# mvp-production

**Objetivo:** Imágenes de Docker y compose de producción que cualquiera puede construir y correr, con proxy, cloudflared opcional, respaldos cifrados y guías de instalación propia y de publicación con Cloudflare.

## User Stories

- **US 70.1 — Compose de producción, túnel de Cloudflare y respaldos** (Back-end Developer)
  1. Dado el archivo `docker-compose.prod.yml` y un `.env` basado en `.env.example`, cuando se ejecuta `docker compose -f docker-compose.prod.yml config`, entonces la configuración es válida e incluye los servicios api, web, admin, db, cloudflared y backup.
  2. Dado el stack de producción arriba en local sin token de túnel, cuando se pide `GET /api/v1/health` al proxy, entonces responde 200.
  3. Dado el servicio de respaldo, cuando se ejecuta el script de respaldo, entonces deja un volcado de PostgreSQL comprimido y cifrado con `BACKUP_ENCRYPTION_KEY`, con fecha, que no se puede leer sin la clave y se restaura con ella, y conserva solo los últimos 14.
  4. Dado el repositorio, cuando se revisa el README de despliegue, entonces describe paso a paso clonar en el servidor, crear el túnel y configurar Access, Turnstile y WAF en Cloudflare.
- **US 70.2 — Instalación propia con Docker para cualquiera** (Full-Stack Developer)
  1. Dado un clon limpio del repo, cuando se ejecuta `bash scripts/setup-env.sh`, entonces se crea `.env` con secretos aleatorios (POSTGRES_PASSWORD, SESSION_SECRET, TOKEN_SECRET, DATA_ENCRYPTION_KEY, BACKUP_ENCRYPTION_KEY, ADMIN_PASSWORD) y claves VAPID, sin sobrescribir valores que ya existían.
  2. Dado el `.env` generado sin claves de Turnstile ni token de túnel, cuando se ejecuta `docker compose -f docker-compose.prod.yml up -d --build`, entonces las imágenes se construyen, la app queda arriba en `http://localhost`, `GET /api/v1/health` responde 200 y el servicio cloudflared no se inicia.
  3. Dado una instancia propia sin claves de Turnstile, cuando alguien se registra, entonces el registro funciona sin Turnstile y la API avisa en su log de arranque que Turnstile está desactivado.
  4. Dado las imágenes de api, web y admin, cuando se inspeccionan, entonces cada una corre como usuario no root.
  5. Dado el README, cuando se lee la sección `Instala tu propia instancia`, entonces explica clonar, `setup-env.sh`, `docker compose up` y cómo activar Cloudflare de forma opcional.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 11).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
