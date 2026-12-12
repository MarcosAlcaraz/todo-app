import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Counts = { subtaskTotal: number; subtaskDone: number };

describe.skipIf(!baseUrl)('subtask counters and cascade through the API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  const setup = async () => {
    const a = await signUp(app, 'ana');
    const listId = (await call('GET', '/lists', a)).json().lists[0].id as string;
    const make = async (title: string) =>
      (await call('POST', `/lists/${listId}/tasks`, a, { title })).json().task as Counts & {
        id: string;
      };
    return { a, listId, make };
  };

  it('shows 0/2, then 1/2 after completing one; 0/0 without subtasks (AC-30.3.1, AC-30.3.2)', async () => {
    const { a, listId, make } = await setup();
    const task = await make('Con subtareas');
    const bare = await make('Sin subtareas');
    expect(task).toMatchObject({ subtaskTotal: 0, subtaskDone: 0 });

    const s1 = (await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'uno' })).json()
      .subtask.id as string;
    await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'dos' });

    const list = async () =>
      (await call('GET', `/lists/${listId}/tasks`, a)).json().tasks as (Counts & { id: string })[];
    const byId = (rows: (Counts & { id: string })[], id: string) => rows.find((r) => r.id === id)!;
    expect(byId(await list(), task.id)).toMatchObject({ subtaskTotal: 2, subtaskDone: 0 });
    expect(byId(await list(), bare.id)).toMatchObject({ subtaskTotal: 0, subtaskDone: 0 });

    await call('PATCH', `/subtasks/${s1}`, a, { completed: true });
    expect(byId(await list(), task.id)).toMatchObject({ subtaskTotal: 2, subtaskDone: 1 });
    const one = (await call('GET', `/tasks/${task.id}`, a)).json().task as Counts;
    expect(one).toMatchObject({ subtaskTotal: 2, subtaskDone: 1 });
    const edited = (await call('PATCH', `/tasks/${task.id}`, a, { title: 'Renombrada' })).json()
      .task as Counts;
    expect(edited).toMatchObject({ subtaskTotal: 2, subtaskDone: 1 });
  });

  it('deleting the task leaves no subtask rows and its subtasks answer 404 (AC-30.3.3)', async () => {
    const { a, make } = await setup();
    const task = await make('Borrar');
    await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'uno' });
    await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'dos' });
    const before = await t.pool.query('SELECT count(*)::int AS n FROM subtasks');
    expect(before.rows[0].n).toBe(2);

    expect((await call('DELETE', `/tasks/${task.id}`, a)).statusCode).toBe(204);
    const after = await t.pool.query('SELECT count(*)::int AS n FROM subtasks');
    expect(after.rows[0].n).toBe(0);
    expect((await call('GET', `/tasks/${task.id}/subtasks`, a)).statusCode).toBe(404);
  });
});
