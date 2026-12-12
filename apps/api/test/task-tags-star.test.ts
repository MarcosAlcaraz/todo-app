import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

describe.skipIf(!baseUrl)('task tags and star API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const listOf = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const newTask = async (auth: Auth, title = 'Tarea') =>
    (await call('POST', `/lists/${await listOf(auth)}/tasks`, auth, { title })).json().task as {
      id: string;
      position: string;
    };
  const newTag = async (auth: Auth, name: string, color: string) =>
    (await call('POST', '/tags', auth, { name, color })).json().tag.id as string;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('shows two assigned tags with name and color in the list (AC-40.1.2)', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a);
    await newTask(a, 'Sin etiquetas');
    const t1 = await newTag(a, 'Casa', '#43a047');
    const t2 = await newTag(a, 'Trabajo', '#1e88e5');
    const put = await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [t2, t1, t2] });
    expect(put.statusCode).toBe(200);
    const expected = [
      { id: t1, name: 'Casa', color: '#43a047' },
      { id: t2, name: 'Trabajo', color: '#1e88e5' },
    ];
    expect(put.json().task.tags).toEqual(expected);
    const tasks = (await call('GET', `/lists/${await listOf(a)}/tasks`, a)).json().tasks;
    expect(tasks.find((x: { id: string }) => x.id === task.id).tags).toEqual(expected);
    expect(tasks.find((x: { title: string }) => x.title === 'Sin etiquetas').tags).toEqual([]);
    expect((await call('GET', `/tasks/${task.id}`, a)).json().task.tags).toEqual(expected);
    // Replacing the set removes the old assignments.
    const one = await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [t1] });
    expect(one.json().task.tags).toEqual([expected[0]]);
    expect(
      (await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [] })).json().task.tags,
    ).toEqual([]);
  });

  it('stars and unstars a task keeping position and completed (AC-40.2.1, AC-40.2.2)', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a);
    expect((await call('GET', `/tasks/${task.id}`, a)).json().task.starred).toBe(false);
    const on = await call('PATCH', `/tasks/${task.id}`, a, { starred: true });
    expect(on.json().task).toMatchObject({
      starred: true,
      position: task.position,
      completed: false,
    });
    expect((await call('GET', `/tasks/${task.id}`, a)).json().task.starred).toBe(true);
    const off = await call('PATCH', `/tasks/${task.id}`, a, { starred: false });
    expect(off.json().task).toMatchObject({ starred: false, position: task.position });
    expect((await call('GET', `/tasks/${task.id}`, a)).json().task.starred).toBe(false);
    expect((await call('PATCH', `/tasks/${task.id}`, a, { starred: 'yes' })).statusCode).toBe(422);
  });

  it('rejects foreign or missing tags and tasks with 404, bad input with 422', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const task = await newTask(a);
    const mine = await newTag(a, 'Mía', '#112233');
    const theirs = await newTag(b, 'Suya', '#112233');
    const put = (auth: Auth, id: string, tagIds: unknown) =>
      call('PUT', `/tasks/${id}/tags`, auth, { tagIds });
    expect((await put(a, task.id, [mine, theirs])).statusCode).toBe(404);
    expect((await put(a, task.id, ['00000000-0000-4000-8000-000000000000'])).statusCode).toBe(404);
    expect((await put(b, task.id, [theirs])).statusCode).toBe(404);
    expect((await put(a, task.id, 'nope')).statusCode).toBe(422);
    expect((await put(a, task.id, ['not-a-uuid'])).statusCode).toBe(422);
    const many = Array.from(
      { length: 21 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    expect((await put(a, task.id, many)).statusCode).toBe(422);
    expect((await call('GET', `/tasks/${task.id}`, a)).json().task.tags).toEqual([]);
    expect(
      (await call('PUT', `/tasks/${task.id}/tags`, undefined, { tagIds: [] })).statusCode,
    ).toBe(401);
  });
});
