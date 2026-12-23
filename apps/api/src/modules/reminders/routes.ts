import type { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError, sendUnreadable } from '../../lib/http.js';
import { createReminderService, type ReminderFailure } from './service.js';

export interface RemindersPluginOptions {
  db: Database;
  cipher: FieldCipher;
}

/** `/tasks/:id/reminder`; every route requires `authenticate` and filters by owner (404, never 403). */
export const remindersPlugin: FastifyPluginCallback<RemindersPluginOptions> = (
  api,
  options,
  done,
) => {
  const service = createReminderService(options);

  const sendFailure = (request: FastifyRequest, reply: FastifyReply, failure: ReminderFailure) => {
    switch (failure.code) {
      case 'invalid_reminder':
        return sendError(reply, 422, 'invalid_reminder', failure.detail);
      case 'task_completed':
        return sendError(reply, 422, 'task_completed', 'A completed task cannot have a reminder');
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
      case 'quota_exceeded':
        return sendError(reply, 422, 'quota_exceeded', 'Limit reached');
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

  api.put<IdParams>('/tasks/:id/reminder', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const body = bodyOf(request);
    const result = await service.set(userId(request), request.params.id, {
      remindAt: body.remindAt,
      timeZone: body.timeZone,
      beforeDue: body.beforeDue,
    });
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.post<IdParams>('/tasks/:id/reminder/snooze', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const body = bodyOf(request);
    const result = await service.snooze(userId(request), request.params.id, {
      minutes: body.minutes,
      timeZone: body.timeZone,
    });
    if (!result.ok) return sendFailure(request, reply, result);
    return { task: result.task };
  });

  api.delete<IdParams>('/tasks/:id/reminder', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.remove(userId(request), request.params.id);
    if (!result.ok) return sendFailure(request, reply, result);
    return reply.code(204).send();
  });

  done();
};
