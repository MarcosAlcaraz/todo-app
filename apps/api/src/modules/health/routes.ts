import type { FastifyPluginCallback } from 'fastify';

/** Liveness only: it does not query the database (readiness arrives with `mvp-auth`). */
export const healthRoutes: FastifyPluginCallback = (api, _opts, done) => {
  api.get('/health', async () => ({ status: 'ok' }));
  done();
};
