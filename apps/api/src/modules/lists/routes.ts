import type { FastifyPluginCallback } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError, sendUnreadable } from '../../lib/http.js';
import { createListService, type ListFailure } from './service.js';

export interface ListsPluginOptions {
  db: Database;
  cipher: FieldCipher;
}

/** `/lists` routes; every one requires `authenticate` and filters by the session user. */
export const listsPlugin: FastifyPluginCallback<ListsPluginOptions> = (api, options, done) => {
  const service = createListService(options);

  const sendFailure = (
    request: Parameters<typeof sendUnreadable>[0],
    reply: Parameters<typeof sendUnreadable>[1],
    failure: ListFailure,
  ) => {
    switch (failure.code) {
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
      case 'quota_exceeded':
        return sendError(reply, 422, 'quota_exceeded', 'List limit reached');
      case 'not_found':
        return notFound(reply);
      case 'data_unreadable':
        return sendUnreadable(request, reply, failure);
    }
  };

  const guard = { preHandler: api.authenticate };
  const userId = (request: { user?: { id: string } }) => request.user!.id;

  api.get('/lists', guard, async (request) => ({
    lists: await service.list(userId(request), (rowId) =>
      request.log.error({ table: 'lists', column: 'name', rowId }, 'encrypted value skipped'),
    ),
  }));

  api.post('/lists', guard, async (request, reply) => {
    const result = await service.create(userId(request), bodyOf(request).name);
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(201).send({ list: result.list });
  });

  api.get<{ Params: { id: string } }>('/lists/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.get(userId(request), request.params.id);
    if (!result.ok) return sendFailure(request, reply, result);
    return { list: result.list };
  });

  api.patch<{ Params: { id: string } }>('/lists/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.update(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { list: result.list };
  });

  api.post<{ Params: { id: string } }>('/lists/:id/reset', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.reset(userId(request), request.params.id);
    if (!result.ok) return sendFailure(request, reply, result);
    return { list: result.list };
  });

  api.delete<{ Params: { id: string } }>('/lists/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.remove(userId(request), request.params.id);
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(204).send();
  });

  done();
};
