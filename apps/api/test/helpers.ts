import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp, type BuildAppOptions } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { createDb, type Database } from '../src/db/client.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { insertUser } from '../src/modules/auth/repository.js';

export const baseUrl = process.env.DATABASE_URL;
if (!baseUrl) console.warn('Database tests skipped: DATABASE_URL is not set');

export const TEST_ORIGIN = 'http://localhost:5183';
export const GOOD_PASSWORD = 'correct-horse-battery';

/** Fixed key for tests only (32 bytes). */
export const TEST_DATA_KEY = Buffer.alloc(32, 7);

export const testConfig = (overrides: Partial<AppConfig> = {}): AppConfig => ({
  databaseUrl: baseUrl ?? '',
  sessionSecret: 'test-session-secret-0123456789',
  tokenSecret: 'test-token-secret-0123456789',
  publicOrigins: [TEST_ORIGIN],
  // Production behind https sets Secure; AC-20.2.1 asserts it.
  cookieSecure: true,
  dataEncryptionKey: TEST_DATA_KEY,
  ...overrides,
});

export interface TestDb {
  db: Database;
  pool: pg.Pool;
  /** Resets the data between tests, keeping the schema. */
  truncate: () => Promise<void>;
  dispose: () => Promise<void>;
}

/** Throwaway database per test file, migrated with the real migrations. */
export async function createTestDb(): Promise<TestDb> {
  const name = `todo_test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const admin = new pg.Client({ connectionString: baseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(baseUrl!);
  url.pathname = `/${name}`;
  const { db, pool } = createDb(url.toString());
  // Dropping the database while idle clients close must not surface as an unhandled error.
  pool.on('error', () => {});
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  return {
    db,
    pool,
    truncate: async () => {
      await pool.query(
        'TRUNCATE users, sessions, refresh_tokens, login_throttle, lists, tasks, subtasks, tags, task_tags, reminders, push_subscriptions, focus_sessions CASCADE',
      );
    },
    dispose: async () => {
      await pool.end();
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

export function buildTestApp(
  db: Database,
  options: Omit<BuildAppOptions, 'config' | 'db'> & { config?: Partial<AppConfig> } = {},
): FastifyInstance {
  const { config, ...rest } = options;
  return buildApp({ db, config: testConfig(config), ...rest });
}

/** Registers a user through the API; returns headers (cookie + Origin) for authenticated calls. */
export async function signUp(
  app: FastifyInstance,
  username: string,
): Promise<{ cookie: string; origin: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { username, password: GOOD_PASSWORD },
  });
  if (response.statusCode !== 201) throw new Error(`register failed: ${response.statusCode}`);
  return { cookie: cookieHeader(response.headers['set-cookie']), origin: TEST_ORIGIN };
}

/** Inserts an account directly (any role/status), bypassing registration. */
export async function createUser(
  db: Database,
  username: string,
  options: { role?: 'user' | 'admin'; password?: string } = {},
) {
  const passwordHash = await hashPassword(options.password ?? GOOD_PASSWORD);
  return insertUser(db, { username, passwordHash, role: options.role ?? 'user' });
}

/** Mobile access token for the account (works against web and admin routes alike). */
export async function bearerFor(
  app: FastifyInstance,
  username: string,
  password = GOOD_PASSWORD,
): Promise<Record<string, string>> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: { username, password },
  });
  return { authorization: `Bearer ${res.json().accessToken}` };
}

/** `name=value` of the first Set-Cookie header, ready to send back as `Cookie`. */
export function cookieHeader(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (first ?? '').split(';')[0]!;
}
