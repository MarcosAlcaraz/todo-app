import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

describe.skipIf(!baseUrl)('task scheduling (task-scheduling)', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, auth: Auth, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const firstList = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('new tasks have no schedule and priority 0', async () => {
    const a = await signUp(app, 'ana');
    const res = await call('POST', `/lists/${await firstList(a)}/tasks`, a, { title: 'Pan' });
    expect(res.json().task).toMatchObject({
      dueDate: null,
      dueTime: null,
      startDate: null,
      someday: false,
      priority: 0,
    });
  });

  it('creates and updates date, time, start, someday and priority', async () => {
    const a = await signUp(app, 'ana');
    const created = await call('POST', `/lists/${await firstList(a)}/tasks`, a, {
      title: 'Dentista',
      dueDate: '2026-12-20',
      dueTime: '09:30',
      priority: 1,
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().task.id as string;
    expect(created.json().task).toMatchObject({
      dueDate: '2026-12-20',
      dueTime: '09:30',
      priority: 1,
    });

    const patched = await call('PATCH', `/tasks/${id}`, a, {
      startDate: '2026-12-18',
      someday: true,
      priority: 3,
    });
    expect(patched.json().task).toMatchObject({
      dueDate: '2026-12-20',
      dueTime: '09:30',
      startDate: '2026-12-18',
      someday: true,
      priority: 3,
    });
    // A time alone uses the stored date.
    const timeOnly = await call('PATCH', `/tasks/${id}`, a, { dueTime: '18:05' });
    expect(timeOnly.json().task).toMatchObject({ dueDate: '2026-12-20', dueTime: '18:05' });
    const again = (await call('GET', `/tasks/${id}`, a)).json().task;
    expect(again).toMatchObject({ dueTime: '18:05', startDate: '2026-12-18', someday: true });
  });

  it('clearing the date clears the time', async () => {
    const a = await signUp(app, 'ana');
    const id = (
      await call('POST', `/lists/${await firstList(a)}/tasks`, a, {
        title: 'X',
        dueDate: '2026-12-20',
        dueTime: '08:00',
      })
    ).json().task.id as string;
    const res = await call('PATCH', `/tasks/${id}`, a, { dueDate: null });
    expect(res.json().task).toMatchObject({ dueDate: null, dueTime: null });
    // A time together with clearing the date is contradictory: rejected.
    const both = await call('PATCH', `/tasks/${id}`, a, { dueDate: null, dueTime: '10:00' });
    expect(both.statusCode).toBe(422);
  });

  it.each([
    [{ dueDate: '2026-02-30' }],
    [{ dueDate: '20-12-2026' }],
    [{ dueTime: '24:00', dueDate: '2026-12-20' }],
    [{ dueTime: '09:00' }],
    [{ startDate: 'mañana' }],
    [{ someday: 'yes' }],
    [{ priority: 5 }],
    [{ priority: 1.5 }],
  ])('rejects invalid scheduling %j with 422', async (body) => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const id = (await call('POST', `/lists/${listId}/tasks`, a, { title: 'X' })).json().task.id;
    const res = await call('PATCH', `/tasks/${id}`, a, body);
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('invalid_input');
    const create = await call('POST', `/lists/${listId}/tasks`, a, { title: 'Y', ...body });
    expect(create.statusCode).toBe(422);
  });

  it('lists accept the priority and due grouping modes', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    for (const viewMode of ['priority', 'due']) {
      const res = await call('PATCH', `/lists/${listId}`, a, { viewMode });
      expect(res.statusCode).toBe(200);
      expect(res.json().list.viewMode).toBe(viewMode);
    }
  });
});
