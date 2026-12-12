import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Subtask = { id: string; taskId: string; title: string; completed: boolean; position: string };

describe.skipIf(!baseUrl)('subtasks API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const newTask = async (auth: Auth) => {
    const listId = (await call('GET', '/lists', auth)).json().lists[0].id as string;
    return (await call('POST', `/lists/${listId}/tasks`, auth, { title: 'Tarea' })).json().task
      .id as string;
  };
  const addSub = async (auth: Auth, taskId: string, title: string) =>
    (await call('POST', `/tasks/${taskId}/subtasks`, auth, { title })).json().subtask as Subtask;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('lists two added subtasks in insertion order (AC-30.3.1)', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    const one = await addSub(a, taskId, 'Primera');
    const two = await addSub(a, taskId, '  Segunda  ');
    expect(two.title).toBe('Segunda');
    expect(one.position < two.position).toBe(true);
    const { subtasks } = (await call('GET', `/tasks/${taskId}/subtasks`, a)).json() as {
      subtasks: Subtask[];
    };
    expect(subtasks.map((s) => s.title)).toEqual(['Primera', 'Segunda']);
  });

  it('completing keeps the position and the title is not stored in clear (AC-30.3.2)', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    const one = await addSub(a, taskId, 'Secreto visible');
    await addSub(a, taskId, 'Otra');
    const done = await call('PATCH', `/subtasks/${one.id}`, a, { completed: true });
    expect(done.statusCode).toBe(200);
    expect(done.json().subtask).toMatchObject({ completed: true, position: one.position });
    const order = (await call('GET', `/tasks/${taskId}/subtasks`, a)).json().subtasks as Subtask[];
    expect(order.map((s) => s.title)).toEqual(['Secreto visible', 'Otra']);
    const raw = await t.pool.query('SELECT title_enc FROM subtasks WHERE id = $1', [one.id]);
    expect(raw.rows[0].title_enc).not.toContain('Secreto');
  });

  it("answers 404 for another user's task and subtask", async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const taskId = await newTask(a);
    const sub = await addSub(a, taskId, 'Privada');
    expect((await call('GET', `/tasks/${taskId}/subtasks`, b)).statusCode).toBe(404);
    expect((await call('POST', `/tasks/${taskId}/subtasks`, b, { title: 'x' })).statusCode).toBe(
      404,
    );
    expect((await call('PATCH', `/subtasks/${sub.id}`, b, { completed: true })).statusCode).toBe(
      404,
    );
    expect((await call('DELETE', `/subtasks/${sub.id}`, b)).statusCode).toBe(404);
    expect((await call('DELETE', `/subtasks/${sub.id}`, a)).statusCode).toBe(204);
  });

  it('validates input and the 100-per-task quota with 422', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    const post = (payload: unknown) => call('POST', `/tasks/${taskId}/subtasks`, a, payload);
    expect((await post({ title: '   ' })).statusCode).toBe(422);
    expect((await post({})).statusCode).toBe(422);
    expect((await post({ title: 'x'.repeat(501) })).statusCode).toBe(422);
    const sub = await addSub(a, taskId, 'ok');
    expect((await call('PATCH', `/subtasks/${sub.id}`, a, { title: '' })).statusCode).toBe(422);

    const userId = (await t.pool.query('SELECT id FROM users')).rows[0].id as string;
    await t.pool.query(
      `INSERT INTO subtasks (task_id, user_id, title_enc, position)
       SELECT $1, $2, 'x', 'q' || g FROM generate_series(1, 99) g`,
      [taskId, userId],
    );
    const over = await post({ title: 'una más' });
    expect(over.statusCode).toBe(422);
    expect(over.json().error).toBe('quota_exceeded');
  });

  it('requires a session (401)', async () => {
    expect(
      (await call('GET', '/tasks/00000000-0000-4000-8000-000000000000/subtasks')).statusCode,
    ).toBe(401);
    expect(
      (await call('PATCH', '/subtasks/00000000-0000-4000-8000-000000000000', undefined, {}))
        .statusCode,
    ).toBe(401);
  });
});
