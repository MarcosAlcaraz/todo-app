import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

describe.skipIf(!baseUrl)('focus timer', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, auth: Auth, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const newTask = async (auth: Auth, title: string) => {
    const listId = (await call('GET', '/lists', auth)).json().lists[0].id as string;
    return (await call('POST', `/lists/${listId}/tasks`, auth, { title })).json().task.id as string;
  };

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('logs sessions and sums them by day and task', async () => {
    const a = await signUp(app, 'ana');
    const essay = await newTask(a, 'Ensayo');
    const mail = await newTask(a, 'Correo');
    const log = (minutes: number, day: string, taskId?: string) =>
      call('POST', '/focus/sessions', a, { minutes, day, taskId });
    const first = await log(25, '2030-05-10', essay);
    expect(first.statusCode).toBe(201);
    expect(first.json().session).toMatchObject({ taskId: essay, minutes: 25, day: '2030-05-10' });
    await log(25, '2030-05-10', essay);
    await log(15, '2030-05-10', mail);
    await log(45, '2030-05-08');
    await log(60, '2030-05-01', mail); // outside the 7 days

    const stats = (await call('GET', '/focus/stats?today=2030-05-10', a)).json().stats;
    expect(stats.today).toEqual({ minutes: 65, sessions: 3 });
    expect(stats.days).toHaveLength(7);
    expect(stats.days[0]).toEqual({ day: '2030-05-04', minutes: 0 });
    expect(stats.days[4]).toEqual({ day: '2030-05-08', minutes: 45 });
    expect(stats.days[6]).toEqual({ day: '2030-05-10', minutes: 65 });
    expect(stats.tasks).toEqual([
      { taskId: essay, title: 'Ensayo', minutes: 50 },
      { taskId: mail, title: 'Correo', minutes: 15 },
    ]);

    // Deleting a task keeps its minutes in the totals, without the task.
    await call('DELETE', `/tasks/${essay}`, a);
    const after = (await call('GET', '/focus/stats?today=2030-05-10', a)).json().stats;
    expect(after.today.minutes).toBe(65);
    expect(after.tasks).toEqual([{ taskId: mail, title: 'Correo', minutes: 15 }]);
  });

  it('accepts sessions of up to 8 hours (change pomodoro)', async () => {
    const a = await signUp(app, 'ana');
    const long = await call('POST', '/focus/sessions', a, { minutes: 480, day: '2030-05-10' });
    expect(long.statusCode).toBe(201);
    expect(long.json().session.minutes).toBe(480);
    expect(
      (await call('POST', '/focus/sessions', a, { minutes: 300, day: '2030-05-10' })).statusCode,
    ).toBe(201);
    for (const minutes of [0, 481]) {
      expect(
        (await call('POST', '/focus/sessions', a, { minutes, day: '2030-05-10' })).statusCode,
      ).toBe(422);
    }
    const stats = (await call('GET', '/focus/stats?today=2030-05-10', a)).json().stats;
    expect(stats.today).toEqual({ minutes: 780, sessions: 2 });
  });

  it('validates input and keeps accounts apart', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const bTask = await newTask(b, 'Secreto');
    for (const payload of [
      { minutes: 0, day: '2030-05-10' },
      { minutes: 481, day: '2030-05-10' },
      { minutes: 2.5, day: '2030-05-10' },
      { minutes: 25, day: '10/05/2030' },
      { minutes: 25, day: '2030-05-10', taskId: 'x' },
    ]) {
      expect((await call('POST', '/focus/sessions', a, payload)).statusCode).toBe(422);
    }
    expect(
      (await call('POST', '/focus/sessions', a, { minutes: 25, day: '2030-05-10', taskId: bTask }))
        .statusCode,
    ).toBe(404);
    await call('POST', '/focus/sessions', b, { minutes: 30, day: '2030-05-10', taskId: bTask });
    const stats = (await call('GET', '/focus/stats?today=2030-05-10', a)).json().stats;
    expect(stats.today).toEqual({ minutes: 0, sessions: 0 });
    expect(stats.tasks).toEqual([]);
    expect((await call('GET', '/focus/stats?today=hoy', a)).statusCode).toBe(422);
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/focus/stats?today=2030-05-10' })).statusCode,
    ).toBe(401);
  });
});
