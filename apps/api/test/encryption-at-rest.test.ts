import { execFileSync } from 'node:child_process';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

const SECRETS = [
  'Comprar leche',
  'Notas privadas de la compra',
  'Lista Secreta Ñandú',
  // shared-lists: the account email is encrypted too; only its HMAC fingerprint is stored.
  'ana.secreta@example.com',
];

describe.skipIf(!baseUrl)('encryption at rest', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let auth: { cookie: string; origin: string };
  let taskId: string;
  let listId: string;
  const logs: string[] = [];

  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    const stream = new Writable({
      write(chunk, _encoding, done) {
        logs.push(String(chunk));
        done();
      },
    });
    app = buildTestApp(t.db, { logger: { level: 'error', stream } });
    auth = await signUp(app, 'ana');
    const list = await call('POST', '/lists', { name: SECRETS[2] });
    listId = list.json().list.id;
    const task = await call('POST', `/lists/${listId}/tasks`, {
      title: SECRETS[0],
      notes: SECRETS[1],
    });
    taskId = task.json().task.id;
    await call('POST', `/lists/${listId}/tasks`, { title: 'Otra tarea intacta' });
    await call('PATCH', '/me/preferences', { email: SECRETS[3] });
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });

  it('stores title, notes and list name encrypted in the row (AC-30.6.1)', async () => {
    const task = (
      await t.pool.query('SELECT title_enc, notes_enc FROM tasks WHERE id = $1', [taskId])
    ).rows[0];
    const list = (await t.pool.query('SELECT name_enc FROM lists WHERE id = $1', [listId])).rows[0];
    for (const stored of [task.title_enc, task.notes_enc, list.name_enc] as string[]) {
      expect(stored.startsWith('v1.')).toBe(true);
      for (const secret of SECRETS) expect(stored).not.toContain(secret);
    }
  });

  it('stores the email encrypted with a keyed fingerprint (shared-lists C1.3)', async () => {
    const user = (await t.pool.query('SELECT email_enc, email_hash FROM users')).rows[0];
    expect(user.email_enc.startsWith('v1.')).toBe(true);
    expect(user.email_hash).toMatch(/^[A-Za-z0-9_-]{43}$/);
    for (const stored of [user.email_enc, user.email_hash] as string[]) {
      expect(stored).not.toContain('ana.secreta');
    }
  });

  it('leaves no plaintext in a pg_dump of the database (AC-30.6.2)', () => {
    const url = (t.pool.options as { connectionString?: string }).connectionString!;
    const dump = execFileSync('pg_dump', ['--dbname', url, '--no-owner'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    expect(dump).toContain('COPY public.tasks');
    for (const secret of SECRETS) expect(dump).not.toContain(secret);
  });

  it('returns the data decrypted through the API (AC-30.6.3)', async () => {
    const task = (await call('GET', `/tasks/${taskId}`)).json().task;
    expect(task).toMatchObject({ title: SECRETS[0], notes: SECRETS[1] });
    const names = (await call('GET', '/lists')).json().lists.map((l: { name: string }) => l.name);
    expect(names).toContain(SECRETS[2]);
  });

  it('detects a tampered value, logs without the value and withholds it (AC-30.6.4)', async () => {
    const stored = (await t.pool.query('SELECT title_enc FROM tasks WHERE id = $1', [taskId]))
      .rows[0].title_enc as string;
    const [version, iv, body] = stored.split('.') as [string, string, string];
    const altered = `${version}.${iv}.${body[0] === 'A' ? 'B' : 'A'}${body.slice(1)}`;
    await t.pool.query('UPDATE tasks SET title_enc = $1 WHERE id = $2', [altered, taskId]);
    logs.length = 0;
    const single = await call('GET', `/tasks/${taskId}`);
    expect(single.statusCode).toBe(500);
    expect(single.json().error).toBe('data_unreadable');
    expect(single.body).not.toContain(SECRETS[0]);

    const collection = (await call('GET', `/lists/${listId}/tasks`)).json().tasks as {
      title: string;
    }[];
    expect(collection.map((x) => x.title)).toEqual(['Otra tarea intacta']);

    const logged = logs.join('');
    expect(logged).toContain(taskId);
    for (const secret of SECRETS) expect(logged).not.toContain(secret);
  });
});
