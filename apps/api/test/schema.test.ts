import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const baseUrl = process.env.DATABASE_URL;
const drizzleDir = fileURLToPath(new URL('../drizzle/', import.meta.url));

/** All migration statements in order (drizzle separates them with `--> statement-breakpoint`). */
function migrationStatements(): string[] {
  return readdirSync(drizzleDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .flatMap((f) => readFileSync(drizzleDir + f, 'utf8').split('--> statement-breakpoint'))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Reverse of the migration: drop every object it creates (tables first, then enums). */
const DOWN = [
  'DROP TABLE "list_members"',
  'DROP TABLE "focus_sessions"',
  'DROP TABLE "push_subscriptions"',
  'DROP TABLE "reminders"',
  'DROP TYPE "reminder_status"',
  'DROP TABLE "task_tags"',
  'DROP TABLE "tags"',
  'DROP TABLE "subtasks"',
  'DROP TABLE "tasks"',
  'DROP TYPE "recurrence_unit"',
  'DROP TABLE "lists"',
  'DROP TYPE "list_view_mode"',
  'DROP TABLE "refresh_tokens"',
  'DROP TABLE "sessions"',
  'DROP TABLE "users"',
  'DROP TABLE "login_throttle"',
  'DROP TYPE "session_kind"',
  'DROP TYPE "user_role"',
  'DROP TYPE "user_status"',
];

// Needs PostgreSQL (architecture §8): skipped with a notice when there is no database.
if (!baseUrl) console.warn('schema.test.ts skipped: DATABASE_URL is not set');

describe.skipIf(!baseUrl)('auth schema migration', () => {
  const dbName = `todo_schema_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  let admin: pg.Client;
  let client: pg.Client;

  const insertUser = (username: string) =>
    client.query(
      `INSERT INTO users (username, password_hash) VALUES ($1, '$argon2id$x') RETURNING id`,
      [username],
    );
  const tableCount = async () =>
    Number(
      (
        await client.query(
          `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'`,
        )
      ).rows[0].count,
    );

  beforeAll(async () => {
    // Isolated throwaway database: the migration uses the `public` schema explicitly.
    admin = new pg.Client({ connectionString: baseUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE "${dbName}"`);
    const url = new URL(baseUrl!);
    url.pathname = `/${dbName}`;
    client = new pg.Client({ connectionString: url.toString() });
    await client.connect();
    for (const statement of migrationStatements()) await client.query(statement);
  });

  afterAll(async () => {
    await client?.end();
    await admin?.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin?.end();
  });

  it('creates the auth and list/task tables with role/status defaults', async () => {
    expect(await tableCount()).toBe(13);
    const { rows } = await insertUser('maria.perez');
    const user = (await client.query('SELECT role, status FROM users WHERE id = $1', [rows[0].id]))
      .rows[0];
    expect(user).toEqual({ role: 'user', status: 'active' });
  });

  it('rejects a duplicate or malformed username', async () => {
    await insertUser('dup_user');
    await expect(insertUser('dup_user')).rejects.toThrow(/users_username_uq/);
    await expect(insertUser('Bad Name')).rejects.toThrow(/users_username_format/);
  });

  it('deletes sessions and refresh tokens when the user is deleted', async () => {
    const userId = (await insertUser('cascade_me')).rows[0].id;
    const sessionId = (
      await client.query(
        `INSERT INTO sessions (user_id, kind, token_hash, expires_at)
         VALUES ($1, 'mobile', 'hash-1', now() + interval '1 day') RETURNING id`,
        [userId],
      )
    ).rows[0].id;
    await client.query(
      `INSERT INTO refresh_tokens (session_id, family_id, token_hash, expires_at)
       VALUES ($1, gen_random_uuid(), 'rt-1', now() + interval '30 days')`,
      [sessionId],
    );
    await client.query('DELETE FROM users WHERE id = $1', [userId]);
    const sessions = await client.query('SELECT 1 FROM sessions WHERE user_id = $1', [userId]);
    const tokens = await client.query('SELECT 1 FROM refresh_tokens WHERE session_id = $1', [
      sessionId,
    ]);
    expect(sessions.rowCount).toBe(0);
    expect(tokens.rowCount).toBe(0);
  });

  it('rolls back cleanly (down) leaving no tables or types behind', async () => {
    for (const statement of DOWN) await client.query(statement);
    expect(await tableCount()).toBe(0);
    const types = await client.query(
      `SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public' AND t.typtype = 'e'`,
    );
    expect(Number(types.rows[0].count)).toBe(0);
    // And up again works.
    for (const statement of migrationStatements()) await client.query(statement);
    expect(await tableCount()).toBe(13);
  });
});
