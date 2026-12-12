import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = { id: string; title: string };

describe.skipIf(!baseUrl)('GET /lists/:id/tasks?q=&includeCompleted=', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const listOf = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const newTask = async (auth: Auth, listId: string, title: string, notes?: string) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title, notes })).json().task as Task;
  const search = async (auth: Auth, listId: string, query: string) => {
    const res = await call('GET', `/lists/${listId}/tasks?${query}`, auth);
    return {
      status: res.statusCode,
      titles: ((res.json().tasks ?? []) as Task[]).map((x) => x.title),
    };
  };

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('matches encrypted rows of that list only, pending and completed (AC-30.4.5)', async () => {
    const a = await signUp(app, 'ana');
    const list = await listOf(a);
    const other = (await call('POST', '/lists', a, { name: 'Otra' })).json().list.id as string;
    await newTask(a, list, 'Comprar leche');
    const done = await newTask(a, list, 'Leche de avena');
    await newTask(a, list, 'Pan');
    await newTask(a, other, 'Leche en otra lista');
    await call('PATCH', `/tasks/${done.id}`, a, { completed: true });

    const raw = (await t.pool.query('SELECT title_enc, notes_enc FROM tasks')).rows;
    expect(JSON.stringify(raw).toLowerCase()).not.toContain('leche');

    const both = await search(a, list, 'q=leche&includeCompleted=true');
    expect(both).toEqual({ status: 200, titles: ['Comprar leche', 'Leche de avena'] });
    expect((await search(a, list, 'q=leche')).titles).toEqual(['Comprar leche']);
  });

  it('ignores case and accents, in title and notes', async () => {
    const a = await signUp(app, 'ana');
    const list = await listOf(a);
    await newTask(a, list, 'Café con leche');
    await newTask(a, list, 'Pasar por la tienda', 'Ir a la cafetería');
    await newTask(a, list, 'Pan');
    expect((await search(a, list, `q=${encodeURIComponent('CAFE')}`)).titles).toEqual([
      'Café con leche',
      'Pasar por la tienda',
    ]);
    expect((await search(a, list, 'q=zzz')).titles).toEqual([]);
  });

  it('keeps the full list without q or with a blank q', async () => {
    const a = await signUp(app, 'ana');
    const list = await listOf(a);
    const done = await newTask(a, list, 'Uno');
    await newTask(a, list, 'Dos');
    await call('PATCH', `/tasks/${done.id}`, a, { completed: true });
    expect((await search(a, list, '')).titles).toEqual(['Uno', 'Dos']);
    expect((await search(a, list, 'q=%20%20')).titles).toEqual(['Uno', 'Dos']);
  });

  it('rejects a too long q, foreign lists and anonymous calls', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const list = await listOf(a);
    expect((await search(a, list, `q=${'x'.repeat(501)}`)).status).toBe(422);
    expect((await search(b, list, 'q=a')).status).toBe(404);
    expect((await call('GET', `/lists/${list}/tasks?q=a`)).statusCode).toBe(401);
  });
});
