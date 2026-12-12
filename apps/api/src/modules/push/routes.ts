import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { VapidConfig } from '../../config.js';
import type { Database } from '../../db/client.js';
import { bodyOf, sendError } from '../../lib/http.js';
import { createPushService, type PushFailure } from './service.js';

export interface PushPluginOptions {
  db: Database;
  /** Absent when Web Push is not configured. */
  vapid?: VapidConfig;
}

/** `/push/*`; every route requires `authenticate` and acts on the caller's own subscriptions. */
export const pushPlugin: FastifyPluginCallback<PushPluginOptions> = (api, options, done) => {
  const service = createPushService(options);

  const sendFailure = (reply: FastifyReply, failure: PushFailure) =>
    failure.code === 'quota_exceeded'
      ? sendError(reply, 422, 'quota_exceeded', 'Push subscription limit reached for this user')
      : sendError(reply, 422, 'invalid_input', failure.detail);

  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;

  api.get('/push/vapid-public-key', guard, async (_request, reply) => {
    if (!options.vapid) return sendError(reply, 503, 'push_disabled', 'Web Push is not configured');
    return { publicKey: options.vapid.publicKey };
  });

  api.post('/push/subscriptions', guard, async (request, reply) => {
    const body = bodyOf(request);
    const result = await service.save(userId(request), {
      endpoint: body.endpoint,
      keys: body.keys,
    });
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(result.created ? 201 : 200).send({ subscription: result.subscription });
  });

  api.delete('/push/subscriptions', guard, async (request, reply) => {
    const result = await service.remove(userId(request), bodyOf(request).endpoint);
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(204).send();
  });

  done();
};
