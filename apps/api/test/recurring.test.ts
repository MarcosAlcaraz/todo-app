import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = {
  id: string;
  title: string;
  notes: string | null;
  completed: boolean;
  dueDate: string | null;
  dueTime: string | null;
  startDate: string | null;
  priority: number;
  starred: boolean;
  recurrence: { unit: string; interval: number; weekdays: number[] } | null;
  tags: { id: string }[];
  subtaskTotal: number;
  subtaskDone: number;
  reminder: { remindAt: string; status: string } | null;
};

describe.skipIf(!baseUrl)('recurring tasks', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const firstList = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const tasksOf = async (auth: Auth, listId: string) =>
    (await call('GET', `/lists/${listId}/tasks`, auth)).json().tasks as Task[];

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('sets, reads and clears a rule; a rule needs a date', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const plain = (await call('POST', `/lists/${listId}/tasks`, a, { title: 'X' })).json()
      .task as Task;
    expect(plain.recurrence).toBeNull();
    const noDate = await call('PATCH', `/tasks/${plain.id}`, a, { recurrence: { unit: 'day' } });
    expect(noDate.statusCode).toBe(422);
    const set = await call('PATCH', `/tasks/${plain.id}`, a, {
      dueDate: '2026-12-14',
      recurrence: { unit: 'week', interval: 1, weekdays: [5, 1] },
    });
    expect(set.json().task.recurrence).toEqual({ unit: 'week', interval: 1, weekdays: [1, 5] });
    // A rule alone uses the stored date.
    const alone = await call('PATCH', `/tasks/${plain.id}`, a, { recurrence: { unit: 'month' } });
    expect(alone.json().task.recurrence).toEqual({ unit: 'month', interval: 1, weekdays: [] });
    const cleared = await call('PATCH', `/tasks/${plain.id}`, a, { dueDate: null });
    expect(cleared.json().task).toMatchObject({ dueDate: null, recurrence: null });
    for (const bad of [
      { unit: 'hour' },
      { unit: 'day', interval: 0 },
      { unit: 'month', weekdays: [1] },
    ]) {
      const res = await call('PATCH', `/tasks/${plain.id}`, a, {
        dueDate: '2026-12-14',
        recurrence: bad,
      });
      expect(res.statusCode).toBe(422);
    }
  });

  it('completing creates the next occurrence with everything copied', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const task = (
      await call('POST', `/lists/${listId}/tasks`, a, {
        title: 'Regar',
        notes: 'las de la terraza',
        dueDate: '2026-12-14',
        dueTime: '09:00',
        startDate: '2026-12-13',
        priority: 2,
        recurrence: { unit: 'week', weekdays: [1, 4] },
      })
    ).json().task as Task;
    await call('PATCH', `/tasks/${task.id}`, a, { starred: true });
    const tag = (await call('POST', '/tags', a, { name: 'casa', color: '#43a047' })).json().tag;
    await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [tag.id] });
    const sub = (await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'Macetas' })).json()
      .subtask;
    await call('PATCH', `/subtasks/${sub.id}`, a, { completed: true });
    await call('PUT', `/tasks/${task.id}/reminder`, a, {
      remindAt: '2026-12-14T15:00:00.000Z',
      timeZone: 'America/Mexico_City',
    });

    const done = await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    expect(done.statusCode).toBe(200);
    const all = await tasksOf(a, listId);
    expect(all).toHaveLength(2);
    const next = all.find((x) => x.id !== task.id)!;
    expect(next).toMatchObject({
      title: 'Regar',
      notes: 'las de la terraza',
      completed: false,
      dueDate: '2026-12-17', // Thursday after Monday the 14th
      dueTime: '09:00',
      startDate: '2026-12-16',
      priority: 2,
      starred: true,
      recurrence: { unit: 'week', interval: 1, weekdays: [1, 4] },
      subtaskTotal: 1,
      subtaskDone: 0,
    });
    expect(next.tags.map((g) => g.id)).toEqual([tag.id]);
    expect(next.reminder).toMatchObject({
      remindAt: '2026-12-17T15:00:00.000Z',
      status: 'pending',
    });

    // Completing again (already completed) does not create another.
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    expect(await tasksOf(a, listId)).toHaveLength(2);
  });

  it('reopening takes back an untouched next occurrence', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const task = (
      await call('POST', `/lists/${listId}/tasks`, a, {
        title: 'Pagar renta',
        dueDate: '2026-12-01',
        recurrence: { unit: 'month' },
      })
    ).json().task as Task;
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    expect(await tasksOf(a, listId)).toHaveLength(2);
    await call('PATCH', `/tasks/${task.id}`, a, { completed: false });
    const after = await tasksOf(a, listId);
    expect(after.map((x) => x.id)).toEqual([task.id]);
    // And completing again creates it again.
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    const again = await tasksOf(a, listId);
    expect(again.find((x) => x.id !== task.id)?.dueDate).toBe('2027-01-01');
  });

  it('a non-recurring task never spawns', async () => {
    const a = await signUp(app, 'ana');
    const listId = await firstList(a);
    const task = (
      await call('POST', `/lists/${listId}/tasks`, a, { title: 'Una vez', dueDate: '2026-12-01' })
    ).json().task as Task;
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    expect(await tasksOf(a, listId)).toHaveLength(1);
  });
});
