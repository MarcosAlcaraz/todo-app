# Backup service: pg_dump + gzip + openssl, daily at 03:00. Build context: the repository root.
# uid/gid 1000 matches the API image's `node` user: both write the shared `backups` volume.
FROM postgres:16-alpine
RUN apk add --no-cache openssl bash \
  && addgroup -S -g 1000 backup \
  && adduser -S -u 1000 -G backup backup \
  && mkdir /backups \
  && chown backup:backup /backups
COPY --chmod=0755 scripts/backup.sh scripts/restore-backup.sh /usr/local/bin/
COPY --chmod=0755 docker/backup/entrypoint.sh /usr/local/bin/backup-entrypoint.sh
USER 1000:1000
ENV BACKUP_DIR=/backups
VOLUME /backups
ENTRYPOINT ["/usr/local/bin/backup-entrypoint.sh"]
