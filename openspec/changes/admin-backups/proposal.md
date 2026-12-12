# admin-backups

## Why

Se pidió (2026-12-11) poder recuperar los datos desde el panel de admin eligiendo una de las copias que
quedan en el servidor, con respaldo cada 24 horas y hasta 10 copias.

## What changes

- Retención de respaldos diarios: 10 (antes 14). Copia previa `prerestore-…` antes de cada restauración (3).
- `scripts/restore-backup.sh`: descifra y verifica antes de tocar la base; borra los esquemas `public` y
  `drizzle` y reproduce el volcado en una sola transacción (una falla deja la base como estaba).
- API: `GET /admin/backups`, `POST /admin/backups`, `POST /admin/backups/:id/restore` (confirmación = id).
  Tras restaurar aplica migraciones y la siembra del primer admin. Imagen con `pg_dump`/`psql` 16.
- Admin: pestaña «Respaldos» (lista, «Respaldar ahora», restaurar con confirmación escrita).
- Compose: la API monta el volumen `backups` con `BACKUP_ENCRYPTION_KEY`; servicio `backup` y API con uid 1000.

## Out of scope

Descargar copias desde el panel y copia automática fuera del servidor.
