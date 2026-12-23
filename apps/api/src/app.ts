import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { API_PREFIX } from '@todo/shared';
import type { AppConfig } from './config.js';
import type { Database } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { adminRoutes } from './modules/admin/routes.js';
import { authPlugin } from './modules/auth/routes.js';
import { seedAdmin } from './modules/auth/seed.js';
import {
  createBackupsService,
  createScriptRunner,
  type BackupRunner,
} from './modules/backups/service.js';
import { createTurnstileVerifier, type TurnstileVerifier } from './modules/auth/turnstile.js';
import { createCipher, createEmailIndex } from './lib/crypto.js';
import { healthRoutes } from './modules/health/routes.js';
import { listsPlugin } from './modules/lists/routes.js';
import { transferPlugin } from './modules/transfer/routes.js';
import { focusPlugin } from './modules/focus/routes.js';
import { preferencesPlugin } from './modules/preferences/routes.js';
import { sharingPlugin } from './modules/sharing/routes.js';
import { pushPlugin } from './modules/push/routes.js';
import { remindersPlugin } from './modules/reminders/routes.js';
import { subtasksPlugin } from './modules/subtasks/routes.js';
import { tagsPlugin } from './modules/tags/routes.js';
import { tasksPlugin } from './modules/tasks/routes.js';

export interface BuildAppOptions {
  logger?: FastifyServerOptions['logger'];
  /** Validated configuration; with `db` it enables the auth and admin modules. */
  config?: AppConfig;
  db?: Database;
  /** Test seam; defaults to the Cloudflare Turnstile check driven by `config`. */
  verifyTurnstile?: TurnstileVerifier;
  /** Test seam for the admin backups; defaults to the backup scripts. */
  backupRunner?: BackupRunner;
}

/**
 * Builds the Fastify instance without listening. Tests use `app.inject()`;
 * `server.ts` adds config loading, migrations and `listen()`.
 * Feature routes register as plugins under `API_PREFIX` (`/api/v1`).
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const { config, db } = options;

  app.register(
    (api, _opts, done) => {
      // Feature plugins (lists, ...) are registered on `api` by each change.
      api.register(healthRoutes);
      if (config && db) {
        const verifyTurnstile =
          options.verifyTurnstile ??
          createTurnstileVerifier(config.turnstileSecretKey, {
            warn: (message) => app.log.warn(message),
          });
        api.register(authPlugin, { db, config, verifyTurnstile });
        const backups = config.backups
          ? createBackupsService({
              dir: config.backups.dir,
              runner:
                options.backupRunner ?? createScriptRunner(config.databaseUrl, config.backups),
              afterRestore: async () => {
                await runMigrations(db);
                await seedAdmin(db, config, app.log);
              },
            })
          : undefined;
        const cipher = createCipher(config.dataEncryptionKey);
        const emailIndex = createEmailIndex(config.dataEncryptionKey);
        api.register(adminRoutes, { prefix: '/admin', db, cipher, emailIndex, backups });
        api.register(listsPlugin, { db, cipher });
        api.register(tasksPlugin, { db, cipher });
        api.register(subtasksPlugin, { db, cipher });
        api.register(remindersPlugin, { db, cipher });
        api.register(pushPlugin, { db, vapid: config.vapid });
        api.register(tagsPlugin, { db, cipher });
        api.register(preferencesPlugin, { db, cipher, emailIndex });
        api.register(sharingPlugin, { db, cipher, emailIndex });
        api.register(focusPlugin, { db, cipher });
        api.register(transferPlugin, { db, cipher });
      }
      done();
    },
    { prefix: API_PREFIX },
  );

  return app;
}
