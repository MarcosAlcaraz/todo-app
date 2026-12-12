# Design: mvp-production

Contexto: ADR-006 (topología), `docs/architecture.md` §6. Un compose de producción que cualquiera construye y corre
sin cuentas de Cloudflare (A-033), con respaldos cifrados (A-023). Sin cambios de esquema ni de contrato HTTP.

## Piezas

| Pieza | Archivo(s) | Notas |
|---|---|---|
| Imágenes | `apps/api/Dockerfile` (ya existe, `USER node`), `apps/web/Dockerfile`, `apps/admin/Dockerfile` | Build multi-etapa con contexto en la raíz; runtime `caddy:2-alpine` (o nginx-unprivileged) sirviendo `dist/` con `USER` no root (uid 10001) en puerto 8080. |
| Proxy | `docker/Caddyfile`, imagen `caddy:2-alpine` | `auto_https off` (TLS lo termina Cloudflare). Sitio `{$SITE_ADDRESS:http://localhost}` → `/api/*` a `api:3000`, resto a `web:8080`; sitio `{$ADMIN_ADDRESS:http://admin.localhost}` → `/api/*` a `api`, resto a `admin:8080`. Cabeceras CSP/HSTS/nosniff. SPA fallback a `index.html`. |
| Compose | `docker-compose.prod.yml` | Solo `proxy` publica `${HTTP_PORT:-80}:80`. `db` con volumen y healthcheck; `api` espera `db` sano (migra al arrancar, ADR-005). Todos con `logging: json-file 10m×3`, `restart: unless-stopped`. |
| cloudflared | `docker/cloudflared/Dockerfile` + `entrypoint.sh` | `compose config` no lista servicios de perfil, y el AC-70.1.1 exige listar `cloudflared`; por eso va sin perfil con una guarda: sin `CLOUDFLARE_TUNNEL_TOKEN` el entrypoint sale 0 y `restart: on-failure` no lo reinicia (no queda corriendo). Con token: `cloudflared tunnel --no-autoupdate run` apuntando a `proxy`. |
| Respaldo | `scripts/backup.sh`, `scripts/restore-backup.sh`, `docker/backup/Dockerfile` | Imagen `postgres:16-alpine` + `openssl`, usuario no root, programada a las 03:00. `pg_dump \| gzip \| openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY` → `/backups/todo-AAAAMMDD-HHMMSS.sql.gz.enc`; luego borra todos menos los 14 más recientes. Variables `PGHOST/PGUSER/PGDATABASE/PGPASSWORD` y `BACKUP_DIR` para probarlo fuera de compose. |
| setup-env | `scripts/setup-env.sh` | Copia `.env.example` a `.env` si falta; cada secreto vacío se genera con `openssl rand` (`DATA_ENCRYPTION_KEY` = 32 bytes base64); `ADMIN_USERNAME=admin` si vacío; VAPID con `web-push` de la API o, sin instalar, `crypto.generateKeyPairSync('ec', prime256v1)` en base64url. Nunca pisa valores existentes. |
| Turnstile | `apps/api/src/server.ts` (o `app.ts`) | Hoy el aviso es perezoso (primer registro). Se agrega un aviso al arrancar sin `TURNSTILE_SECRET_KEY` (AC-70.2.3), sin quitar el existente. |
| README | `README.md` | Secciones `Instala tu propia instancia` y `Publícala en internet con Cloudflare`. |

## Decisiones

- `HTTP_PORT` por defecto 80 (AC-70.2.2 pide `http://localhost`); configurable si el puerto está ocupado.
- Las pruebas de infraestructura son scripts `tests/*.sh` (convención del repo) que se limpian con `trap`.
- El cifrado usa `openssl` (sin dependencias extra); la clave nunca va en argv (`-pass env:`).
- Los gates con Docker tienen precedente en `tests/compose-health.sh`.

## Testing strategy

Un script por capacidad: `tests/setup-env.sh`, `tests/backup.sh`, `tests/prod-images.sh`, `tests/prod-compose.sh`,
`tests/readme-deploy.sh` y una prueba Vitest para el aviso de Turnstile. Presupuesto: ≤ 6 pruebas por task.
