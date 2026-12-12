import type { FastifyReply, FastifyRequest } from 'fastify';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

export function sendError(reply: FastifyReply, status: number, error: string, message: string) {
  return reply.code(status).send({ error, message });
}

export const notFound = (reply: FastifyReply) => sendError(reply, 404, 'not_found', 'Not found');

export const bodyOf = (request: FastifyRequest): Record<string, unknown> =>
  request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>) : {};

/** Logs an undecryptable value (never the value itself) and answers 500 `data_unreadable`. */
export function sendUnreadable(
  request: FastifyRequest,
  reply: FastifyReply,
  info: { table: string; column: string; rowId: string },
) {
  request.log.error(info, 'encrypted value could not be decrypted');
  return sendError(reply, 500, 'data_unreadable', 'Stored data could not be read');
}
