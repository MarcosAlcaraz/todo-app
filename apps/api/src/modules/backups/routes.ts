import type { FastifyPluginCallback, FastifyReply } from 'fastify';
import type { BackupFailure, BackupsService } from './service.js';

export interface BackupRoutesOptions {
  /** Absent when BACKUP_DIR / BACKUP_ENCRYPTION_KEY are not set: every route answers 503. */
  service?: BackupsService;
}

function sendFailure(reply: FastifyReply, failure: BackupFailure) {
  switch (failure.code) {
    case 'not_found':
      return reply.code(404).send({ error: 'not_found', message: 'Backup not found' });
    case 'busy':
      return reply
        .code(409)
        .send({ error: 'busy', message: 'Another backup or restore is in progress' });
    case 'confirmation_mismatch':
      return reply
        .code(422)
        .send({ error: 'confirmation_mismatch', message: 'The typed id does not match' });
  }
}

type IdParams = { id: string };

/**
 * `/api/v1/admin/backups`: registered inside `adminRoutes`, so the admin guard already applies.
 * Restoring replaces every user's data with the copy (sessions included).
 */
export const backupRoutes: FastifyPluginCallback<BackupRoutesOptions> = (api, options, done) => {
  const { service } = options;
  if (!service) {
    api.all('/backups*', async (_request, reply) =>
      reply.code(503).send({
        error: 'backups_disabled',
        message: 'BACKUP_DIR and BACKUP_ENCRYPTION_KEY are not set',
      }),
    );
    done();
    return;
  }

  api.get('/backups', async () => ({ backups: await service.list() }));

  api.post('/backups', async (request, reply) => {
    const result = await service.create();
    if (!result.ok) return sendFailure(reply, result);
    request.log.info({ backup: result.backup.id, by: request.user?.id }, 'backup created by admin');
    return reply.code(201).send({ backup: result.backup });
  });

  api.post<{ Params: IdParams; Body: { confirm?: unknown } }>(
    '/backups/:id/restore',
    async (request, reply) => {
      const confirm = (request.body as { confirm?: unknown } | undefined)?.confirm;
      const result = await service.restore(request.params.id, confirm);
      if (!result.ok) return sendFailure(reply, result);
      request.log.warn(
        { restored: result.restored, safetyCopy: result.safetyCopy, by: request.user?.id },
        'database restored from backup by admin',
      );
      return { restored: result.restored, safetyCopy: result.safetyCopy };
    },
  );

  done();
};
