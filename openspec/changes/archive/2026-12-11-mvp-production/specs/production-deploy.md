# Spec: production-deploy (change mvp-production)

Cubre AC-70.1.1 a AC-70.1.4 y AC-70.2.1 a AC-70.2.5. Decisiones de topología: ADR-006.

## Requirement: compose de producción
- `docker-compose.prod.yml` define `db`, `api`, `web`, `admin`, `proxy`, `cloudflared` y `backup`, y es
  válido con `docker compose -f docker-compose.prod.yml config` y un `.env` basado en `.env.example`.
- Solo `proxy` publica un puerto (`80` en el host). `http://localhost` sirve la web; `/api/*` llega a la API;
  `GET /api/v1/health` responde 200 por el proxy.
- `cloudflared` no arranca sin `CLOUDFLARE_TUNNEL_TOKEN` (guarda de arranque) y apunta al proxy cuando lo hay.
- Logs `json-file` 10 MB × 3 en todos los servicios.

## Requirement: imágenes no root
- Las imágenes de `api`, `web` y `admin` corren con un usuario distinto de root (`docker image inspect` → `Config.User`).

## Requirement: respaldos cifrados
- `backup` ejecuta `scripts/backup.sh`: `pg_dump | gzip | openssl enc -aes-256-cbc -pbkdf2` con `BACKUP_ENCRYPTION_KEY`,
  archivo con fecha, sin la clave no se lee, con ella se restaura; conserva solo los 14 más recientes; corre a diario a las 03:00.

## Requirement: setup-env
- `bash scripts/setup-env.sh` crea `.env` desde `.env.example` con secretos aleatorios y claves VAPID, sin sobrescribir
  valores ya presentes; idempotente.

## Requirement: Turnstile opcional
- Sin `TURNSTILE_SECRET_KEY` el registro funciona y la API escribe un aviso en el log al arrancar.

## Requirement: documentación
- README: sección `Instala tu propia instancia` (clonar, `setup-env.sh`, `docker compose up`, Cloudflare opcional) y
  guía de publicación con Cloudflare (clonar, crear túnel, Access, Turnstile, WAF).
