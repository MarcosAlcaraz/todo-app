import type { FastifyPluginCallback, FastifyReply } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { bodyOf, isUuid, notFound, sendError } from '../../lib/http.js';
import type { EmailIndex } from './email.js';
import { createSharingService, type SharingFailure } from './service.js';

export interface SharingPluginOptions {
  db: Database;
  cipher: FieldCipher;
  emailIndex: EmailIndex;
}

/**
 * Shared lists (shared-lists): members of a list and the user's invitations. Every route requires
 * `authenticate`; a list the user cannot open answers 404, never 403.
 */
export const sharingPlugin: FastifyPluginCallback<SharingPluginOptions> = (api, options, done) => {
  const service = createSharingService(options);
  const guard = { preHandler: api.authenticate };
  const userId = (request: { user?: { id: string } }) => request.user!.id;
  type ListParams = { Params: { id: string } };

  const sendFailure = (reply: FastifyReply, failure: SharingFailure) => {
    switch (failure.code) {
      case 'not_found':
        return notFound(reply);
      case 'user_not_found':
        return sendError(
          reply,
          404,
          'user_not_found',
          'Nobody on this server has that email or username',
        );
      case 'already_member':
        return sendError(reply, 409, 'already_member', 'That person is already in this list');
      case 'cannot_invite_self':
        return sendError(reply, 422, 'cannot_invite_self', 'You cannot invite yourself');
      case 'inbox_not_shareable':
        return sendError(reply, 422, 'inbox_not_shareable', 'The inbox cannot be shared');
      case 'members_limit':
        return sendError(reply, 422, 'members_limit', 'This list has the most members allowed');
      case 'rate_limited':
        return sendError(reply, 429, 'rate_limited', 'Too many invitations; try again later');
      case 'invalid_input':
        return sendError(reply, 422, 'invalid_input', failure.detail);
    }
  };

  api.get<ListParams>('/lists/:id/members', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.members(userId(request), request.params.id);
    if (!result.ok) return sendFailure(reply, result);
    return { members: result.members };
  });

  api.post<ListParams>('/lists/:id/members', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.invite(
      userId(request),
      request.params.id,
      bodyOf(request).identifier,
    );
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(201).send({ member: result.member });
  });

  api.delete<{ Params: { id: string; userId: string } }>(
    '/lists/:id/members/:userId',
    guard,
    async (request, reply) => {
      const { id, userId: personId } = request.params;
      if (!isUuid(id) || !isUuid(personId)) return notFound(reply);
      const result = await service.remove(userId(request), id, personId.toLowerCase());
      if (!result.ok) return sendFailure(reply, result);
      return reply.code(204).send();
    },
  );

  api.get('/me/invitations', guard, async (request) => ({
    invitations: await service.invitations(userId(request)),
  }));

  api.post<ListParams>('/me/invitations/:id/accept', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.accept(userId(request), request.params.id);
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(204).send();
  });

  api.post<ListParams>('/me/invitations/:id/decline', guard, async (request, reply) => {
    if (!isUuid(request.params.id)) return notFound(reply);
    const result = await service.decline(userId(request), request.params.id);
    if (!result.ok) return sendFailure(reply, result);
    return reply.code(204).send();
  });

  done();
};
