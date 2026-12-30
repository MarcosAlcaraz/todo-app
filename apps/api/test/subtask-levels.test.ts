import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
interface Row {
  id: string;
  title: string;
  completed: boolean;
}

describe.skipIf(!baseUrl)('tasks and subtasks as two levels (header-subtareas-cuenta)', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let ana: Auth;
  let listId: string;

  const call = async (method: 'GET' | 'POST' | 'PATCH', url: string, body?: object, auth = ana) => {
    const res = await app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: body });
    return { status: res.statusCode, body: res.json() };
  };
  const task = async (title: string, list = listId): Promise<string> =>
    (await call('POST', `/lists/${list}/tasks`, { title })).body.task.id;
  const sub = async (taskId: string, title: string): Promise<string> =>
    (await call('POST', `/tasks/${taskId}/subtasks`, { title })).body.subtask.id;
  const titles = (rows: Row[]) => rows.map((r) => r.title);
  const tasks = async (list = listId) =>
    titles((await call('GET', `/lists/${list}/tasks`)).body.tasks);
  const subs = async (taskId: string) =>
    titles((await call('GET', `/tasks/${taskId}/subtasks`)).body.subtasks);

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(async () => {
    await t.truncate();
    ana = await signUp(app, 'ana');
    listId = (await call('GET', '/lists')).body.lists[0].id;
  });

  it('lists the subtasks of a whole list, only for who can open it', async () => {
    const a = await task('A');
    const b = await task('B');
    await sub(a, 'a1');
    await sub(b, 'b1');
    const other = (await call('POST', '/lists', { name: 'Otra' })).body.list.id;
    await sub(await task('C', other), 'c1');
    const { body } = await call('GET', `/lists/${listId}/subtasks`);
    expect(titles(body.subtasks).sort()).toEqual(['a1', 'b1']);
    const eve = await signUp(app, 'eve');
    expect((await call('GET', `/lists/${listId}/subtasks`, undefined, eve)).status).toBe(404);
  });

  it('nests a task where asked, followed by its own subtasks, keeping their state', async () => {
    const a = await task('A');
    const b = await task('B');
    await sub(a, 'a1');
    const a2 = await sub(a, 'a2');
    const b1 = await sub(b, 'b1');
    await sub(b, 'b2');
    await call('PATCH', `/subtasks/${b1}`, { completed: true });
    const res = await call('POST', `/tasks/${b}/nest`, { parentId: a, beforeId: a2 });
    expect(res.status).toBe(200);
    expect(res.body.subtask).toMatchObject({ taskId: a, title: 'B', completed: false });
    expect(await tasks()).toEqual(['A']);
    expect(await subs(a)).toEqual(['a1', 'B', 'b1', 'b2', 'a2']);
    const rows = (await call('GET', `/tasks/${a}/subtasks`)).body.subtasks as Row[];
    expect(rows.find((r) => r.title === 'b1')!.completed).toBe(true);
    const raw = await t.pool.query('SELECT title_enc FROM subtasks');
    expect(raw.rows.every((r) => r.title_enc !== 'B')).toBe(true);
  });

  it('rejects nesting in itself, in another list or in a task of someone else', async () => {
    const a = await task('A');
    const other = (await call('POST', '/lists', { name: 'Otra' })).body.list.id;
    const c = await task('C', other);
    const nest = (id: string, parentId: string, auth = ana) =>
      call('POST', `/tasks/${id}/nest`, { parentId, beforeId: null }, auth);
    expect((await nest(a, a)).status).toBe(422);
    expect((await nest(a, c)).status).toBe(404);
    expect((await nest(a, 'nope')).status).toBe(422);
    const eve = await signUp(app, 'eve');
    const mine = (await call('GET', '/lists', undefined, eve)).body.lists[0].id;
    const e = (await call('POST', `/lists/${mine}/tasks`, { title: 'E' }, eve)).body.task.id;
    expect((await nest(e, a, eve)).status).toBe(404);
    expect((await nest(a, e)).status).toBe(404);
    expect(await tasks()).toEqual(['A']);
  });

  it('moves a subtask inside its task and to another one', async () => {
    const a = await task('A');
    const b = await task('B');
    const a1 = await sub(a, 'a1');
    await sub(a, 'a2');
    const b1 = await sub(b, 'b1');
    const move = (id: string, taskId: string, beforeId: string | null) =>
      call('POST', `/subtasks/${id}/move`, { taskId, beforeId });
    expect((await move(a1, a, null)).status).toBe(200);
    expect(await subs(a)).toEqual(['a2', 'a1']);
    expect((await move(a1, b, b1)).status).toBe(200);
    expect(await subs(a)).toEqual(['a2']);
    expect(await subs(b)).toEqual(['a1', 'b1']);
    const eve = await signUp(app, 'eve');
    expect(
      (await call('POST', `/subtasks/${a1}/move`, { taskId: b, beforeId: null }, eve)).status,
    ).toBe(404);
  });

  it('turns a subtask into a task: before another one, or at the end of another list', async () => {
    const a = await task('A');
    const b = await task('B');
    const a1 = await sub(a, 'a1');
    const a2 = await sub(a, 'a2');
    await call('PATCH', `/subtasks/${a2}`, { completed: true });
    const one = await call('POST', `/subtasks/${a1}/promote`, { beforeId: b });
    expect(one.status).toBe(201);
    expect(one.body.task).toMatchObject({ title: 'a1', listId, completed: false });
    expect(await tasks()).toEqual(['A', 'a1', 'B']);
    const other = (await call('POST', '/lists', { name: 'Otra' })).body.list.id;
    const two = await call('POST', `/subtasks/${a2}/promote`, { listId: other });
    expect(two.body.task).toMatchObject({ title: 'a2', listId: other, completed: true });
    expect(await subs(a)).toEqual([]);
    const eve = await signUp(app, 'eve');
    const b1 = await sub(b, 'b1');
    expect((await call('POST', `/subtasks/${b1}/promote`, {}, eve)).status).toBe(404);
  });
});
