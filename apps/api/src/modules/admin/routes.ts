import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import type { EmailIndex } from '../sharing/email.js';
import { backupRoutes } from '../backups/routes.js';
import type { BackupsService } from '../backups/service.js';
import { createAdminService, type AdminFailure } from './service.js';

export interface AdminRoutesOptions {
  db: Database;
  cipher: FieldCipher;
  emailIndex: EmailIndex;
  /** Backups of the whole database; absent when not configured (routes answer 503). */
  backups?: BackupsService;
}

function sendFailure(reply: FastifyReply, failure: AdminFailure) {
  switch (failure.code) {
    case 'not_found':
      return reply.code(404).send({ error: 'not_found', message: 'User not found' });
    case 'cannot_target_self':
      return reply
        .code(409)
        .send({ error: 'cannot_target_self', message: 'You cannot do this to your own account' });
    case 'last_admin':
      return reply
        .code(409)
        .send({ error: 'last_admin', message: 'At least one active admin must remain' });
    case 'confirmation_mismatch':
      return reply
        .code(422)
        .send({ error: 'confirmation_mismatch', message: 'The typed username does not match' });
    case 'email_taken':
      return reply
        .code(409)
        .send({ error: 'email_taken', message: 'Another account uses that email' });
    case 'invalid_input':
      return reply.code(422).send({ error: 'invalid_input', message: failure.detail });
  }
}

const bodyOf = (request: FastifyRequest): Record<string, unknown> =>
  request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>) : {};

type IdParams = { id: string };

/**
 * `/api/v1/admin/*`: every route (and every unknown path) under this prefix requires the
 * `admin` role, via the admin panel cookie or the web session / Bearer token. The admin only
 * sees account data (A-020). Must be registered after `authPlugin`.
 */
export const adminRoutes: FastifyPluginCallback<AdminRoutesOptions> = (admin, options, done) => {
  const service = createAdminService(options);
  const guard = admin.requireRole('admin', { adminCookie: true });
  admin.addHook('preHandler', guard);
  // Unknown admin paths answer 403/401 to non-admins instead of leaking a 404.
  admin.setNotFoundHandler({ preHandler: guard }, (_request, reply) =>
    reply.code(404).send({ error: 'not_found', message: 'Not found' }),
  );

  admin.get('/ping', async () => ({ status: 'ok' }));

  admin.register(backupRoutes, { service: options.backups });

  admin.get('/users', async (request, reply) => {
    const result = await service.list(request.query as Record<string, unknown>);
    if (!result.ok) return sendFailure(reply, result);
    return result.page;
  });

  admin.post<{ Params: IdParams }>('/users/:id/reset-password', async (request, reply) => {
    const result = await service.resetPassword(request.user!.id, request.params.id);
    if (!result.ok) return sendFailure(reply, result);
    reply.header('Cache-Control', 'no-store');
    return { temporaryPassword: result.temporaryPassword };
  });

  for (const action of ['disable', 'enable'] as const) {
    admin.post<{ Params: IdParams }>(`/users/:id/${action}`, async (request, reply) => {
      const status = action === 'disable' ? 'disabled' : 'active';
      const result = await service.setStatus(request.user!.id, request.params.id, status);
      if (!result.ok) return sendFailure(reply, result);
      return { user: result.user };
    });
  }

  admin.delete<{ Params: IdParams }>('/users/:id', async (request, reply) => {
    const result = await service.remove(
      request.user!.id,
      request.params.id,
      bodyOf(request).confirmUsername,
    );
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(204).send();
  });

  admin.put<{ Params: IdParams }>('/users/:id/email', async (request, reply) => {
    const result = await service.setEmail(request.params.id, bodyOf(request).email);
    if (!result.ok) return sendFailure(reply, result);
    return { user: result.user };
  });

  admin.get<{ Params: IdParams }>('/users/:id/sharing', async (request, reply) => {
    const result = await service.sharing(request.params.id);
    if (!result.ok) return sendFailure(reply, result);
    return { impact: result.impact };
  });

  admin.post<{ Params: IdParams }>('/users/:id/role', async (request, reply) => {
    const result = await service.setRole(request.user!.id, request.params.id, bodyOf(request).role);
    if (!result.ok) return sendFailure(reply, result);
    return { user: result.user };
  });

  done();
};
