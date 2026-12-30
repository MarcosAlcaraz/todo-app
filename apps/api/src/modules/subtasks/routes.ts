import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError, sendUnreadable } from '../../lib/http.js';
import { createTaskService } from '../tasks/service.js';
import { createSubtaskService, type SubtaskFailure } from './service.js';

export interface SubtasksPluginOptions {
  db: Database;
  cipher: FieldCipher;
}

/** `/tasks/:id/subtasks` and `/subtasks/:id`; every route requires `authenticate` and filters by owner. */
export const subtasksPlugin: FastifyPluginCallback<SubtasksPluginOptions> = (
  api,
  options,
  done,
) => {
  const service = createSubtaskService(options);
  const taskService = createTaskService(options);

  const sendFailure = (request: FastifyRequest, reply: FastifyReply, failure: SubtaskFailure) => {
    switch (failure.code) {
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
      case 'quota_exceeded':
        return sendError(reply, 422, 'quota_exceeded', 'Limit reached for this task or list');
      case 'not_found':
        return notFound(reply);
      case 'data_unreadable':
        return sendUnreadable(request, reply, failure);
    }
  };

  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;
  type IdParams = { Params: { id: string } };

  api.get<IdParams>('/tasks/:id/subtasks', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.list(userId(request), request.params.id, (rowId) =>
      request.log.error({ table: 'subtasks', column: 'title', rowId }, 'encrypted value skipped'),
    );
    if (!result.ok) return sendFailure(request, reply, result);
    return { subtasks: result.subtasks };
  });

  api.post<IdParams>('/tasks/:id/subtasks', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.create(userId(request), request.params.id, {
      title: bodyOf(request).title,
    });
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(201).send({ subtask: result.subtask });
  });

  // header-subtareas-cuenta: subtasks shown under their tasks in the list, and the two-level drag.
  api.get<IdParams>('/lists/:id/subtasks', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.listOfList(userId(request), request.params.id, (rowId) =>
      request.log.error({ table: 'subtasks', column: 'title', rowId }, 'encrypted value skipped'),
    );
    if (!result.ok) return sendFailure(request, reply, result);
    return { subtasks: result.subtasks };
  });

  api.post<IdParams>('/tasks/:id/nest', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.nest(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { subtask: result.subtask };
  });

  api.post<IdParams>('/subtasks/:id/move', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.move(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { subtask: result.subtask };
  });

  api.post<IdParams>('/subtasks/:id/promote', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.promote(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    const created = await taskService.get(userId(request), result.taskId);
    if (!created.ok) return notFound(reply);
    return reply.code(201).send({ task: created.task });
  });

  api.patch<IdParams>('/subtasks/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.update(userId(request), request.params.id, bodyOf(request));
    if (!result.ok) return sendFailure(request, reply, result);
    return { subtask: result.subtask };
  });

  api.delete<IdParams>('/subtasks/:id', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.remove(userId(request), request.params.id);
    if (!result.ok) return notFound(reply);
    return reply.code(204).send();
  });

  done();
};
