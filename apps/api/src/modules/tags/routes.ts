import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError, sendUnreadable } from '../../lib/http.js';
import { createTagService, type TagFailure } from './service.js';

export interface TagsPluginOptions {
  db: Database;
  cipher: FieldCipher;
}

/** `/tags` and `/tags/:id`; every route requires `authenticate` and filters by owner. */
export const tagsPlugin: FastifyPluginCallback<TagsPluginOptions> = (api, options, done) => {
  const service = createTagService(options);

  const sendFailure = (request: FastifyRequest, reply: FastifyReply, failure: TagFailure) => {
    switch (failure.code) {
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
      case 'quota_exceeded':
        return sendError(reply, 422, 'quota_exceeded', 'Tag limit reached');
      case 'not_found':
        return notFound(reply);
      case 'data_unreadable':
        return sendUnreadable(request, reply, failure);
    }
  };

  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;
  type IdParams = { Params: { id: string } };

  api.get('/tags', guard, async (request) => {
    const tags = await service.list(userId(request), (rowId) =>
      request.log.error({ table: 'tags', column: 'name', rowId }, 'encrypted value skipped'),
    );
    return { tags };
  });

  api.post('/tags', guard, async (request, reply) => {
    const body = bodyOf(request);
    const result = await service.create(userId(request), { name: body.name, color: body.color });
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(201).send({ tag: result.tag });
  });

  api.patch<IdParams>('/tags/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.update(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { tag: result.tag };
  });

  api.put('/tags/order', guard, async (request, reply) => {
    const result = await service.reorder(userId(request), bodyOf(request).ids);
    if (!result.ok) return sendFailure(request, reply, result);
    return { tags: result.tags };
  });

  api.post<IdParams>('/tags/:id/merge', guard, async (request, reply) => {
    const into = bodyOf(request).into;
    if (!isUuid(request.params.id) || (typeof into === 'string' && !isUuid(into))) {
      return notFound(reply);
    }
    const result = await service.merge(userId(request), request.params.id, into);
    if (!result.ok) return sendFailure(request, reply, result);
    return { tag: result.tag };
  });

  api.delete<IdParams>('/tags/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.remove(userId(request), request.params.id);
    if (!result.ok) return notFound(reply);
    return reply.code(204).send();
  });

  done();
};
