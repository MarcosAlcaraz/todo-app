import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = { id: string; title: string; position: string };

describe.skipIf(!baseUrl)('POST /tasks/:id/move', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, auth?: Auth, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const listOf = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const newTask = async (auth: Auth, title: string, listId?: string) =>
    (await call('POST', `/lists/${listId ?? (await listOf(auth))}/tasks`, auth, { title })).json()
      .task as Task;
  const order = async (auth: Auth, listId?: string) =>
    (
      (await call('GET', `/lists/${listId ?? (await listOf(auth))}/tasks`, auth)).json()
        .tasks as Task[]
    ).map((x) => x.title);
  const rows = async () =>
    (await t.pool.query('SELECT * FROM tasks ORDER BY created_at, id')).rows as Record<
      string,
      unknown
    >[];

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('moves C before A and only C changes (AC-40.3.2)', async () => {
    const a = await signUp(app, 'ana');
    const A = await newTask(a, 'A');
    await newTask(a, 'B');
    const C = await newTask(a, 'C');
    const before = await rows();
    const response = await call('POST', `/tasks/${C.id}/move`, a, { beforeId: A.id });
    expect(response.statusCode).toBe(200);
    expect(response.json().task).toMatchObject({ id: C.id, title: 'C' });
    expect(await order(a)).toEqual(['C', 'A', 'B']);
    const after = await rows();
    const changed = after
      .map((row, i) => (JSON.stringify(row) !== JSON.stringify(before[i]) ? i : -1))
      .filter((i) => i >= 0);
    expect(changed).toEqual([2]); // rows are ordered by creation: A, B, C
    const [was, now] = [before[2]!, after[2]!];
    const diff = Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k]));
    expect(diff.sort()).toEqual(['position', 'updated_at']);
  });

  it('sends the task to the end with beforeId null', async () => {
    const a = await signUp(app, 'ana');
    const A = await newTask(a, 'A');
    await newTask(a, 'B');
    await newTask(a, 'C');
    expect((await call('POST', `/tasks/${A.id}/move`, a, { beforeId: null })).statusCode).toBe(200);
    expect(await order(a)).toEqual(['B', 'C', 'A']);
  });

  it('keeps the expected order with completed tasks in between', async () => {
    const a = await signUp(app, 'ana');
    const A = await newTask(a, 'A');
    const B = await newTask(a, 'B');
    const C = await newTask(a, 'C');
    const D = await newTask(a, 'D');
    await call('PATCH', `/tasks/${B.id}`, a, { completed: true });
    // Move a completed task, then move another one across a completed task.
    expect((await call('POST', `/tasks/${B.id}/move`, a, { beforeId: A.id })).statusCode).toBe(200);
    expect(await order(a)).toEqual(['B', 'A', 'C', 'D']);
    expect((await call('POST', `/tasks/${D.id}/move`, a, { beforeId: A.id })).statusCode).toBe(200);
    expect(await order(a)).toEqual(['B', 'D', 'A', 'C']);
    expect((await call('POST', `/tasks/${C.id}/move`, a, { beforeId: D.id })).statusCode).toBe(200);
    expect(await order(a)).toEqual(['B', 'C', 'D', 'A']);
  });

  it('answers 404 without changes for another list or another user', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const A = await newTask(a, 'A');
    const other = (await call('POST', '/lists', a, { name: 'Otra' })).json().list.id as string;
    const X = await newTask(a, 'X', other);
    const snapshot = await rows();
    expect((await call('POST', `/tasks/${A.id}/move`, a, { beforeId: X.id })).statusCode).toBe(404);
    expect((await call('POST', `/tasks/${A.id}/move`, b, { beforeId: null })).statusCode).toBe(404);
    const ghost = '00000000-0000-4000-8000-000000000000';
    expect((await call('POST', `/tasks/${A.id}/move`, a, { beforeId: ghost })).statusCode).toBe(
      404,
    );
    expect((await call('POST', `/tasks/${ghost}/move`, a, { beforeId: null })).statusCode).toBe(
      404,
    );
    expect(await rows()).toEqual(snapshot);
  });

  it('validates beforeId with 422 and requires a session', async () => {
    const a = await signUp(app, 'ana');
    const A = await newTask(a, 'A');
    expect((await call('POST', `/tasks/${A.id}/move`, a, { beforeId: 'nope' })).statusCode).toBe(
      422,
    );
    expect((await call('POST', `/tasks/${A.id}/move`, a, { beforeId: A.id })).statusCode).toBe(422);
    expect((await call('POST', `/tasks/${A.id}/move`, a, {})).statusCode).toBe(422);
    const anon = await app.inject({
      method: 'POST',
      url: `/api/v1/tasks/${A.id}/move`,
      payload: { beforeId: null },
    });
    expect(anon.statusCode).toBe(401);
    // PATCH still ignores position.
    const patched = await call('PATCH', `/tasks/${A.id}`, a, { position: 'zzz', title: 'A2' });
    expect(patched.json().task.position).toBe(A.position);
  });
});
