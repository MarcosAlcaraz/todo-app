import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = { id: string; title: string };

describe.skipIf(!baseUrl)('inbox and views (views-today-upcoming)', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const lists = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists as {
      id: string;
      inbox: boolean;
      name: string;
    }[];
  const add = async (auth: Auth, listId: string, title: string, extra: object = {}) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title, ...extra })).json().task as Task;
  const view = async (auth: Auth, path: string) => {
    const res = await call('GET', `/views/${path}`, auth);
    expect(res.statusCode).toBe(200);
    return (res.json().tasks as Task[]).map((x) => x.title);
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

  it('the first list is the inbox and cannot be deleted, archived or nested', async () => {
    const a = await signUp(app, 'ana');
    const [inbox] = await lists(a);
    expect(inbox).toMatchObject({ inbox: true });
    const other = (await call('POST', '/lists', a, { name: 'Otra' })).json().list as {
      id: string;
      inbox: boolean;
    };
    expect(other.inbox).toBe(false);
    expect((await call('DELETE', `/lists/${inbox!.id}`, a)).statusCode).toBe(422);
    expect((await call('PATCH', `/lists/${inbox!.id}`, a, { archived: true })).statusCode).toBe(
      422,
    );
    expect((await call('PATCH', `/lists/${inbox!.id}`, a, { parentId: other.id })).statusCode).toBe(
      422,
    );
    expect((await call('PATCH', `/lists/${other.id}`, a, { parentId: inbox!.id })).statusCode).toBe(
      422,
    );
    expect((await call('PATCH', `/lists/${inbox!.id}`, a, { name: 'Entrada' })).statusCode).toBe(
      200,
    );
  });

  it('an account without inbox gets its first active list as inbox', async () => {
    const a = await signUp(app, 'ana');
    await t.pool.query('UPDATE lists SET inbox = false');
    expect((await lists(a)).filter((l) => l.inbox)).toHaveLength(1);
  });

  it('today: due today or overdue, started, not someday, across active lists', async () => {
    const a = await signUp(app, 'ana');
    const [inbox] = await lists(a);
    const other = (await call('POST', '/lists', a, { name: 'Otra' })).json().list.id as string;
    const archived = (await call('POST', '/lists', a, { name: 'Vieja' })).json().list.id as string;
    await add(a, inbox!.id, 'hoy tarde', { dueDate: '2026-12-12', dueTime: '18:00' });
    await add(a, other, 'hoy temprano', { dueDate: '2026-12-12', dueTime: '08:00' });
    await add(a, other, 'vencida', { dueDate: '2026-12-01' });
    await add(a, other, 'mañana', { dueDate: '2026-12-13' });
    await add(a, other, 'sin fecha');
    await add(a, other, 'algún día', { dueDate: '2026-12-12', someday: true });
    await add(a, other, 'aún no empieza', { dueDate: '2026-12-12', startDate: '2026-12-14' });
    await add(a, archived, 'archivada', { dueDate: '2026-12-12' });
    await call('PATCH', `/lists/${archived}`, a, { archived: true });
    const done = await add(a, other, 'hecha', { dueDate: '2026-12-12' });
    await call('PATCH', `/tasks/${done.id}`, a, { completed: true });
    expect(await view(a, 'today?today=2026-12-12')).toEqual([
      'vencida',
      'hoy temprano',
      'hoy tarde',
    ]);
    expect(await view(a, 'upcoming?today=2026-12-12')).toEqual(['mañana']);
    expect(await view(a, 'upcoming?today=2026-12-12&days=1')).toEqual(['mañana']);
    expect(await view(a, 'upcoming?today=2026-12-11&days=1')).toEqual([
      'hoy temprano',
      'hoy tarde',
    ]);
  });

  it('completed: newest first with paging; other users never leak', async () => {
    const a = await signUp(app, 'ana');
    const [inbox] = await lists(a);
    for (const title of ['uno', 'dos', 'tres']) {
      const task = await add(a, inbox!.id, title);
      await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
      await new Promise((r) => setTimeout(r, 5));
    }
    const res = await call('GET', '/views/completed?limit=2', a);
    const page = res.json().tasks as (Task & { completedAt: string })[];
    expect(page.map((x) => x.title)).toEqual(['tres', 'dos']);
    const rest = await view(
      a,
      `completed?limit=2&before=${encodeURIComponent(page[1]!.completedAt)}`,
    );
    expect(rest).toEqual(['uno']);
    const b = await signUp(app, 'beto');
    expect(await view(b, 'completed')).toEqual([]);
    expect(await view(b, 'today?today=2026-12-12')).toEqual([]);
  });

  it.each([
    'today',
    'today?today=12-12-2026',
    'upcoming?today=2026-12-12&days=0',
    'upcoming?today=2026-12-12&days=40',
    'completed?limit=0',
    'completed?before=ayer',
  ])('rejects %s with 422', async (path) => {
    const a = await signUp(app, 'ana');
    expect((await call('GET', `/views/${path}`, a)).statusCode).toBe(422);
  });

  it('unknown views are 404', async () => {
    const a = await signUp(app, 'ana');
    expect((await call('GET', '/views/someday', a)).statusCode).toBe(404);
  });
});
