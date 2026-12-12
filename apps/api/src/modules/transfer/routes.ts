import { exportFileName, localIsoDate, MAX_IMPORT_BYTES } from '@todo/shared';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import { sendError } from '../../lib/http.js';
import { createTransferService } from './service.js';

/** import-export: `GET /me/export?format=json|csv` and `POST /me/import`. */
export const transferPlugin: FastifyPluginCallback<{ db: Database; cipher: FieldCipher }> = (
  api,
  options,
  done,
) => {
  const service = createTransferService(options);
  const guard = { preHandler: api.authenticate };
  const userId = (request: FastifyRequest) => request.user!.id;
  const skip =
    (request: FastifyRequest) => (info: { table: string; column: string; rowId: string }) =>
      request.log.error(info, 'encrypted value skipped');

  api.get<{ Querystring: { format?: string } }>('/me/export', guard, async (request, reply) => {
    const format = request.query.format ?? 'json';
    if (format !== 'json' && format !== 'csv') {
      return sendError(reply, 422, 'invalid_input', 'format must be json or csv');
    }
    const name = exportFileName(localIsoDate(), format);
    reply.header('Content-Disposition', `attachment; filename="${name}"`);
    reply.header('Cache-Control', 'no-store');
    if (format === 'csv') {
      reply.type('text/csv; charset=utf-8');
      // BOM so spreadsheet apps read UTF-8.
      return `\uFEFF${await service.exportCsv(userId(request), skip(request))}`;
    }
    return service.exportAll(userId(request), skip(request));
  });

  api.post('/me/import', { ...guard, bodyLimit: MAX_IMPORT_BYTES }, async (request, reply) => {
    const outcome = await service.importAll(userId(request), request.body);
    if (!outcome.ok) {
      return sendError(reply, 422, outcome.code, outcome.detail);
    }
    return reply.status(201).send({ result: outcome.result });
  });

  done();
};
