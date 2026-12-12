import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { createWebPushSender, startReminderScheduler } from './jobs/reminders.js';
import { createCipher } from './lib/crypto.js';
import { seedAdmin } from './modules/auth/seed.js';
import { warnIfTurnstileDisabled } from './modules/auth/turnstile.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const config = loadConfig();
const { db, pool } = createDb(config.databaseUrl);
const app = buildApp({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, config, db });
app.addHook('onClose', async () => {
  await pool.end();
});

warnIfTurnstileDisabled(config.turnstileSecretKey, app.log);

if (config.vapid) {
  // ADR-006: in-process scheduler, only when Web Push is configured.
  const scheduler = startReminderScheduler({
    db,
    cipher: createCipher(config.dataEncryptionKey),
    sender: createWebPushSender(config.vapid),
    log: app.log,
  });
  app.addHook('onClose', async () => {
    scheduler.stop();
  });
}

try {
  // ADR-005: migrations at start.
  await runMigrations(db);
  await seedAdmin(db, config, app.log);
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await pool.end().catch(() => {});
  process.exit(1);
}
