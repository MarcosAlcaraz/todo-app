# Tasks: admin-backups

- [x] 1.1 Retención 10 y prefijo `prerestore` en `scripts/backup.sh`; prueba `tests/backup.sh`.
- [x] 1.2 Restauración atómica y verificada en `scripts/restore-backup.sh`; casos de esquema nuevo y llave errónea.
- [x] 2.1 Config `BACKUP_DIR` + `BACKUP_ENCRYPTION_KEY`; módulo `apps/api/src/modules/backups`; prueba `admin-backups.test.ts`.
- [x] 2.2 Imagen de la API con cliente PostgreSQL 16 y volumen compartido; `openapi.yaml`.
- [x] 3.1 Pestaña «Respaldos» del admin (es/en); prueba `backups.test.tsx`.
- [x] 4.1 Verificación en el stack local: respaldar, registrar, restaurar y comprobar.
