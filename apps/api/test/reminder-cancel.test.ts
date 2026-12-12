import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const ZONE = 'America/Mexico_City';

describe.skipIf(!baseUrl)('reminders API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const newTask = async (auth: Auth) => {
    const listId = (await call('GET', '/lists', auth)).json().lists[0].id as string;
    return (await call('POST', `/lists/${listId}/tasks`, auth, { title: 'Pagar renta' })).json()
      .task.id as string;
  };
  const setReminder = (auth: Auth | undefined, taskId: string, remindAt = inHours(2)) =>
    call('PUT', `/tasks/${taskId}/reminder`, auth, { remindAt, timeZone: ZONE });
  const reminderRows = async (taskId: string) =>
    (await t.pool.query('SELECT status FROM reminders WHERE task_id = $1', [taskId])).rows;
  /** What the scheduler selects: pending, due-or-future, task not completed. */
  const schedulable = async (taskId: string) =>
    (
      await t.pool.query(
        `SELECT r.id FROM reminders r JOIN tasks k ON k.id = r.task_id
         WHERE r.status = 'pending' AND k.completed_at IS NULL AND r.task_id = $1`,
        [taskId],
      )
    ).rows;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('setting a reminder shows it pending on the task; replacing keeps one row', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    expect((await call('GET', `/tasks/${taskId}`, a)).json().task.reminder).toBeNull();

    const first = await setReminder(a, taskId, inHours(2));
    expect(first.statusCode).toBe(200);
    expect(first.json().task.reminder).toMatchObject({ status: 'pending', timeZone: ZONE });

    const later = inHours(5);
    const second = await setReminder(a, taskId, later);
    expect(second.json().task.reminder.remindAt).toBe(new Date(later).toISOString());
    expect(await reminderRows(taskId)).toHaveLength(1);

    const listId = first.json().task.listId as string;
    const listed = (await call('GET', `/lists/${listId}/tasks`, a)).json().tasks;
    expect(listed[0].reminder).toMatchObject({ status: 'pending' });
  });

  it('completing the task cancels the reminder so the scheduler no longer sees it (AC-60.3.5)', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    await setReminder(a, taskId);
    expect(await schedulable(taskId)).toHaveLength(1);

    const done = await call('PATCH', `/tasks/${taskId}`, a, { completed: true });
    expect(done.statusCode).toBe(200);
    expect(done.json().task.reminder.status).toBe('cancelled');
    expect(await reminderRows(taskId)).toEqual([{ status: 'cancelled' }]);
    expect(await schedulable(taskId)).toHaveLength(0);

    // Un-completing does not revive it, and a completed task cannot get a new one.
    await call('PATCH', `/tasks/${taskId}`, a, { completed: false });
    expect(await reminderRows(taskId)).toEqual([{ status: 'cancelled' }]);
    await call('PATCH', `/tasks/${taskId}`, a, { completed: true });
    const blocked = await setReminder(a, taskId);
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json().error).toBe('task_completed');
  });

  it('deleting the task or the reminder leaves no reminder row (AC-60.3.5)', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    await setReminder(a, taskId);
    expect((await call('DELETE', `/tasks/${taskId}`, a)).statusCode).toBe(204);
    expect(await reminderRows(taskId)).toHaveLength(0);

    const other = await newTask(a);
    await setReminder(a, other);
    expect((await call('DELETE', `/tasks/${other}/reminder`, a)).statusCode).toBe(204);
    expect(await reminderRows(other)).toHaveLength(0);
  });

  it('rejects past dates and invalid zones with 422 invalid_reminder', async () => {
    const a = await signUp(app, 'ana');
    const taskId = await newTask(a);
    const past = await setReminder(a, taskId, inHours(-1));
    expect(past.statusCode).toBe(422);
    expect(past.json().error).toBe('invalid_reminder');
    const zone = await call('PUT', `/tasks/${taskId}/reminder`, a, {
      remindAt: inHours(1),
      timeZone: 'Mars/Olympus',
    });
    expect(zone.statusCode).toBe(422);
    expect(await reminderRows(taskId)).toHaveLength(0);
  });

  it("answers 404 for another user's task and 401 without a session", async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const taskId = await newTask(a);
    expect((await setReminder(b, taskId)).statusCode).toBe(404);
    expect((await call('DELETE', `/tasks/${taskId}/reminder`, b)).statusCode).toBe(404);
    expect((await setReminder(undefined, taskId)).statusCode).toBe(401);
  });
});
