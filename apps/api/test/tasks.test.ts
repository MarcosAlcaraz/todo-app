import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = {
  id: string;
  title: string;
  notes: string | null;
  completed: boolean;
  position: string;
};

describe.skipIf(!baseUrl)('tasks API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const firstList = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const addTask = async (auth: Auth, listId: string, title: string, notes?: string) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title, notes })).json().task as Task;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('appends tasks at the end and returns them decrypted (AC-30.2.1, AC-30.6.3)', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const one = await addTask(a, listId, 'Primera', 'con notas');
    const two = await addTask(a, listId, '  Segunda  ');
    expect(two.title).toBe('Segunda');
    const { tasks } = (await call('GET', `/lists/${listId}/tasks`, a)).json() as { tasks: Task[] };
    expect(tasks.map((x) => x.title)).toEqual(['Primera', 'Segunda']);
    expect(tasks[0]).toMatchObject({ notes: 'con notas', completed: false });
    expect(one.position < two.position).toBe(true);
  });

  it('edits title and notes and persists them (AC-30.2.2)', async () => {
    const a = await signUp(app, 'ana');
    const task = await addTask(a, await firstList(a), 'Viejo');
    const patched = await call('PATCH', `/tasks/${task.id}`, a, { title: 'Nuevo', notes: 'nota' });
    expect(patched.statusCode).toBe(200);
    const again = (await call('GET', `/tasks/${task.id}`, a)).json().task as Task;
    expect(again).toMatchObject({ title: 'Nuevo', notes: 'nota' });
    const cleared = await call('PATCH', `/tasks/${task.id}`, a, { notes: null });
    expect(cleared.json().task.notes).toBeNull();
  });

  it('completing and unchecking keeps the position (AC-30.2.3, AC-30.2.5)', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const first = await addTask(a, listId, 'A');
    await addTask(a, listId, 'B');
    const done = (await call('PATCH', `/tasks/${first.id}`, a, { completed: true })).json()
      .task as Task & { completedAt: string | null };
    expect(done.completed).toBe(true);
    expect(done.completedAt).not.toBeNull();
    expect(done.position).toBe(first.position);
    const undone = (await call('PATCH', `/tasks/${first.id}`, a, { completed: false })).json()
      .task as Task & { completedAt: string | null };
    expect(undone).toMatchObject({ completed: false, completedAt: null, position: first.position });
    const order = (await call('GET', `/lists/${listId}/tasks`, a)).json().tasks as Task[];
    expect(order.map((x) => x.title)).toEqual(['A', 'B']);
  });

  it('deletes a task and then answers 404 (AC-30.2.6)', async () => {
    const a = await signUp(app, 'ana');
    const task = await addTask(a, await firstList(a), 'Borrar');
    expect((await call('DELETE', `/tasks/${task.id}`, a)).statusCode).toBe(204);
    expect((await call('GET', `/tasks/${task.id}`, a)).statusCode).toBe(404);
    expect((await call('DELETE', `/tasks/${task.id}`, a)).statusCode).toBe(404);
  });

  it("answers 404 for another user's tasks and lists", async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const listId = await firstList(a);
    const task = await addTask(a, listId, 'Privada');
    expect((await call('GET', `/tasks/${task.id}`, b)).statusCode).toBe(404);
    expect((await call('PATCH', `/tasks/${task.id}`, b, { title: 'x' })).statusCode).toBe(404);
    expect((await call('DELETE', `/tasks/${task.id}`, b)).statusCode).toBe(404);
    expect((await call('GET', `/lists/${listId}/tasks`, b)).statusCode).toBe(404);
    expect((await call('POST', `/lists/${listId}/tasks`, b, { title: 'x' })).statusCode).toBe(404);
    expect((await call('GET', `/tasks/${task.id}`, a)).statusCode).toBe(200);
  });

  it('validates input and quota with 422', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const post = (payload: unknown) => call('POST', `/lists/${listId}/tasks`, a, payload);
    expect((await post({ title: '   ' })).statusCode).toBe(422);
    expect((await post({})).statusCode).toBe(422);
    expect((await post({ title: 'x'.repeat(501) })).statusCode).toBe(422);
    expect((await post({ title: 'ok', notes: 'n'.repeat(10001) })).statusCode).toBe(422);
    const task = await addTask(a, listId, 'ok');
    expect((await call('PATCH', `/tasks/${task.id}`, a, { title: '' })).statusCode).toBe(422);
    expect((await call('PATCH', `/tasks/${task.id}`, a, { completed: 'yes' })).statusCode).toBe(
      422,
    );

    const userId = (await t.pool.query('SELECT id FROM users')).rows[0].id as string;
    await t.pool.query(
      `INSERT INTO tasks (list_id, user_id, title_enc, position)
       SELECT $1, $2, 'x', 'q' || g FROM generate_series(1, 1999) g`,
      [listId, userId],
    );
    const over = await post({ title: 'una más' });
    expect(over.statusCode).toBe(422);
    expect(over.json().error).toBe('quota_exceeded');
  });
});
