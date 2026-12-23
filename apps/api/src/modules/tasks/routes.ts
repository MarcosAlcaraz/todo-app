import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError, sendUnreadable } from '../../lib/http.js';
import { createTaskService, type TaskFailure } from './service.js';

export interface TasksPluginOptions {
  db: Database;
  cipher: FieldCipher;
}

/** `/lists/:id/tasks` and `/tasks/:id`; every route requires `authenticate` and filters by owner. */
export const tasksPlugin: FastifyPluginCallback<TasksPluginOptions> = (api, options, done) => {
  const service = createTaskService(options);

  const sendFailure = (request: FastifyRequest, reply: FastifyReply, failure: TaskFailure) => {
    switch (failure.code) {
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
      case 'quota_exceeded':
        return sendError(reply, 422, 'quota_exceeded', 'Task limit reached for this list');
      case 'assignee_not_member':
        return sendError(reply, 422, 'assignee_not_member', 'That person is not in this list');
      case 'not_found':
        return notFound(reply);
      case 'data_unreadable':
        return sendUnreadable(request, reply, failure);
    }
  };

  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;
  type IdParams = { Params: { id: string } };

  api.get<IdParams & { Querystring: { q?: unknown; includeCompleted?: unknown } }>(
    '/lists/:id/tasks',
    guard,
    async (request, reply) => {
      if (!isUuid(request.params.id)) return notFound(reply);
      const result = await service.listTasks(
        userId(request),
        request.params.id,
        (rowId) =>
          request.log.error(
            { table: 'tasks', column: 'title/notes', rowId },
            'encrypted value skipped',
          ),
        { q: request.query.q, includeCompleted: request.query.includeCompleted },
      );
      if (!result.ok) return sendFailure(request, reply, result);
      return { tasks: result.tasks };
    },
  );

  api.get<{ Params: { kind: string }; Querystring: Record<string, unknown> }>(
    '/views/:kind',
    guard,
    async (request, reply) => {
      const result = await service.view(
        userId(request),
        request.params.kind,
        request.query,
        (rowId) =>
          request.log.error(
            { table: 'tasks', column: 'title/notes', rowId },
            'encrypted value skipped',
          ),
      );
      if (!result.ok) return sendFailure(request, reply, result);
      return { tasks: result.tasks };
    },
  );

  api.post<IdParams>('/lists/:id/tasks', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const body = bodyOf(request);
    const result = await service.create(userId(request), request.params.id, {
      ...body,
      title: body.title,
      notes: body.notes,
    });
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(201).send({ task: result.task });
  });

  api.get<IdParams>('/tasks/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.get(userId(request), request.params.id);
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.patch<IdParams>('/tasks/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.update(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.post<IdParams>('/tasks/:id/move', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const body = bodyOf(request);
    const result = await service.move(
      userId(request),
      request.params.id,
      'beforeId' in body ? body.beforeId : undefined,
    );
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.put<IdParams>('/tasks/:id/tags', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.setTags(
      userId(request),
      request.params.id,
      bodyOf(request).tagIds,
    );
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.delete<IdParams>('/tasks/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.remove(userId(request), request.params.id);
    if (!result.ok) return notFound(reply);
    return reply.code(204).send();
  });

  done();
};
