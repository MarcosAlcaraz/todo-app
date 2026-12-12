import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type List = {
  id: string;
  color: string | null;
  archived: boolean;
  parentId: string | null;
  reusable: boolean;
  taskCount: number;
  doneCount: number;
};

describe.skipIf(!baseUrl)('lists-plus', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const newList = async (auth: Auth, name: string) =>
    (await call('POST', '/lists', auth, { name })).json().list as List;
  const patch = (auth: Auth, id: string, body: object) => call('PATCH', `/lists/${id}`, auth, body);
  const getList = async (auth: Auth, id: string) =>
    (await call('GET', `/lists/${id}`, auth)).json().list as List;
  const addTask = async (auth: Auth, listId: string, title: string) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title })).json().task as { id: string };

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('new lists have the defaults and progress counts', async () => {
    const a = await signUp(app, 'ana');
    const l = await newList(a, 'Casa');
    expect(l).toMatchObject({
      color: null,
      archived: false,
      parentId: null,
      reusable: false,
      taskCount: 0,
      doneCount: 0,
    });
    const one = await addTask(a, l.id, 'Uno');
    await addTask(a, l.id, 'Dos');
    await call('PATCH', `/tasks/${one.id}`, a, { completed: true });
    expect(await getList(a, l.id)).toMatchObject({ taskCount: 2, doneCount: 1 });
  });

  it('sets and clears a palette color, rejects others', async () => {
    const a = await signUp(app, 'ana');
    const l = await newList(a, 'Casa');
    expect((await patch(a, l.id, { color: '#1E88E5' })).json().list.color).toBe('#1e88e5');
    expect((await patch(a, l.id, { color: null })).json().list.color).toBeNull();
    expect((await patch(a, l.id, { color: '#123456' })).statusCode).toBe(422);
    expect((await patch(a, l.id, { reusable: 'yes' })).statusCode).toBe(422);
    expect((await patch(a, l.id, { archived: 1 })).statusCode).toBe(422);
  });

  it('nests one level and rejects cycles and deeper nesting', async () => {
    const a = await signUp(app, 'ana');
    const parent = await newList(a, 'Trabajo');
    const child = await newList(a, 'Proyecto');
    const other = await newList(a, 'Otra');
    expect((await patch(a, child.id, { parentId: parent.id })).json().list.parentId).toBe(
      parent.id,
    );
    expect((await patch(a, child.id, { parentId: child.id })).statusCode).toBe(422);
    expect((await patch(a, other.id, { parentId: child.id })).statusCode).toBe(422);
    expect((await patch(a, parent.id, { parentId: other.id })).statusCode).toBe(422);
    const foreign = await signUp(app, 'beto');
    const theirs = await newList(foreign, 'Suya');
    expect((await patch(a, other.id, { parentId: theirs.id })).statusCode).toBe(404);
    await call('DELETE', `/lists/${parent.id}`, a);
    expect((await getList(a, child.id)).parentId).toBeNull();
  });

  it('archives a parent with its children and restores them', async () => {
    const a = await signUp(app, 'ana');
    const parent = await newList(a, 'Trabajo');
    const child = await newList(a, 'Proyecto');
    await patch(a, child.id, { parentId: parent.id });
    expect((await patch(a, parent.id, { archived: true })).json().list.archived).toBe(true);
    expect((await getList(a, child.id)).archived).toBe(true);
    const other = await newList(a, 'Otra');
    expect((await patch(a, other.id, { parentId: parent.id })).statusCode).toBe(422);
    // A child restored alone leaves the archived parent.
    const restored = (await patch(a, child.id, { archived: false })).json().list as List;
    expect(restored).toMatchObject({ archived: false, parentId: null });
    await patch(a, parent.id, { archived: false });
    expect((await getList(a, parent.id)).archived).toBe(false);
    const all = (await call('GET', '/lists', a)).json().lists as List[];
    expect(all).toHaveLength(4);
  });

  it('resets a reusable list: tasks and subtasks back to pending', async () => {
    const a = await signUp(app, 'ana');
    const l = await newList(a, 'Maleta');
    await patch(a, l.id, { reusable: true });
    const task = await addTask(a, l.id, 'Cepillo');
    const sub = (await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'Pasta' })).json()
      .subtask as { id: string };
    await call('PATCH', `/subtasks/${sub.id}`, a, { completed: true });
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    const res = await call('POST', `/lists/${l.id}/reset`, a);
    expect(res.statusCode).toBe(200);
    expect(res.json().list).toMatchObject({ reusable: true, taskCount: 1, doneCount: 0 });
    const subs = (await call('GET', `/tasks/${task.id}/subtasks`, a)).json().subtasks;
    expect(subs[0].completed).toBe(false);
    const foreign = await signUp(app, 'beto');
    expect((await call('POST', `/lists/${l.id}/reset`, foreign)).statusCode).toBe(404);
  });

  it('orders tags, counts their tasks and merges them', async () => {
    const a = await signUp(app, 'ana');
    const mk = async (name: string) =>
      (await call('POST', '/tags', a, { name, color: '#43a047' })).json().tag as { id: string };
    const casa = await mk('casa');
    const hogar = await mk('hogar');
    const auto = await mk('auto');
    const listId = (await call('GET', '/lists', a)).json().lists[0].id as string;
    const t1 = await addTask(a, listId, 'Barrer');
    const t2 = await addTask(a, listId, 'Pintar');
    await call('PUT', `/tasks/${t1.id}/tags`, a, { tagIds: [casa.id, hogar.id] });
    await call('PUT', `/tasks/${t2.id}/tags`, a, { tagIds: [hogar.id] });

    const names = async () =>
      ((await call('GET', '/tags', a)).json().tags as { name: string; taskCount: number }[]).map(
        (g) => `${g.name}:${g.taskCount}`,
      );
    expect(await names()).toEqual(['casa:1', 'hogar:2', 'auto:0']);

    const order = await call('PUT', '/tags/order', a, { ids: [auto.id, hogar.id, casa.id] });
    expect(order.statusCode).toBe(200);
    expect(await names()).toEqual(['auto:0', 'hogar:2', 'casa:1']);
    expect((await call('PUT', '/tags/order', a, { ids: [auto.id, hogar.id] })).statusCode).toBe(
      422,
    );
    expect(
      (await call('PUT', '/tags/order', a, { ids: [auto.id, auto.id, casa.id] })).statusCode,
    ).toBe(422);

    const merged = await call('POST', `/tags/${hogar.id}/merge`, a, { into: casa.id });
    expect(merged.statusCode).toBe(200);
    expect(merged.json().tag).toMatchObject({ name: 'casa', taskCount: 2 });
    expect(await names()).toEqual(['auto:0', 'casa:2']);
    expect((await call('POST', `/tags/${casa.id}/merge`, a, { into: casa.id })).statusCode).toBe(
      422,
    );
    expect((await call('POST', `/tags/${hogar.id}/merge`, a, { into: casa.id })).statusCode).toBe(
      404,
    );
  });
});
