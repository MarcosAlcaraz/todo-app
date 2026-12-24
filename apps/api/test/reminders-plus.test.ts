import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Reminder = { remindAt: string; timeZone: string; status: string; beforeDue: number | null };
type Task = { id: string; dueDate: string | null; reminder: Reminder | null; completed: boolean };

const ZONE = 'America/Mexico_City'; // UTC-6 all year

describe.skipIf(!baseUrl)('reminders-plus', () => {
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
  const newTask = async (auth: Auth, extra: object = {}) =>
    (
      await call('POST', `/lists/${await firstList(auth)}/tasks`, auth, { title: 'X', ...extra })
    ).json().task as Task;
  const getTask = async (auth: Auth, id: string) =>
    (await call('GET', `/tasks/${id}`, auth)).json().task as Task;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('a relative reminder is computed from the date and moves with it', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a, { dueDate: '2030-05-10', dueTime: '10:00' });
    const set = await call('PUT', `/tasks/${task.id}/reminder`, a, {
      beforeDue: 60,
      timeZone: ZONE,
    });
    expect(set.statusCode).toBe(200);
    expect(set.json().task.reminder).toMatchObject({
      remindAt: '2030-05-10T15:00:00.000Z',
      beforeDue: 60,
      status: 'pending',
    });
    await call('PATCH', `/tasks/${task.id}`, a, { dueDate: '2030-05-12' });
    expect((await getTask(a, task.id)).reminder?.remindAt).toBe('2030-05-12T15:00:00.000Z');
    // Without a time it uses 09:00.
    await call('PATCH', `/tasks/${task.id}`, a, { dueTime: null });
    expect((await getTask(a, task.id)).reminder?.remindAt).toBe('2030-05-12T14:00:00.000Z');
    // Moved into the past: kept as missed.
    await call('PATCH', `/tasks/${task.id}`, a, { dueDate: '2020-01-01' });
    expect((await getTask(a, task.id)).reminder?.status).toBe('missed');
    // Clearing the date removes it.
    await call('PATCH', `/tasks/${task.id}`, a, { dueDate: null });
    expect((await getTask(a, task.id)).reminder).toBeNull();
  });

  it('a fixed reminder does not move with the date', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a, { dueDate: '2030-05-10' });
    await call('PUT', `/tasks/${task.id}/reminder`, a, {
      remindAt: '2030-05-01T12:00:00.000Z',
      timeZone: ZONE,
    });
    await call('PATCH', `/tasks/${task.id}`, a, { dueDate: '2030-06-10' });
    expect((await getTask(a, task.id)).reminder).toMatchObject({
      remindAt: '2030-05-01T12:00:00.000Z',
      beforeDue: null,
    });
  });

  it('validates relative reminders', async () => {
    const a = await signUp(app, 'ana');
    const noDate = await newTask(a);
    const res = await call('PUT', `/tasks/${noDate.id}/reminder`, a, {
      beforeDue: 0,
      timeZone: ZONE,
    });
    expect(res.statusCode).toBe(422);
    const dated = await newTask(a, { dueDate: '2030-05-10' });
    for (const beforeDue of [-1, 1.5, 20000, 'una hora']) {
      const r = await call('PUT', `/tasks/${dated.id}/reminder`, a, { beforeDue, timeZone: ZONE });
      expect(r.statusCode).toBe(422);
    }
    const past = await newTask(a, { dueDate: '2020-05-10' });
    expect(
      (await call('PUT', `/tasks/${past.id}/reminder`, a, { beforeDue: 0, timeZone: ZONE }))
        .statusCode,
    ).toBe(422);
  });

  it('snooze puts the reminder minutes from now', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a, { dueDate: '2030-05-10' });
    await call('PUT', `/tasks/${task.id}/reminder`, a, { beforeDue: 0, timeZone: ZONE });
    const before = Date.now();
    const res = await call('POST', `/tasks/${task.id}/reminder/snooze`, a, { minutes: 10 });
    expect(res.statusCode).toBe(200);
    const reminder = res.json().task.reminder as Reminder;
    const at = Date.parse(reminder.remindAt);
    expect(at).toBeGreaterThanOrEqual(before + 10 * 60_000 - 1000);
    expect(at).toBeLessThanOrEqual(Date.now() + 10 * 60_000 + 1000);
    expect(reminder).toMatchObject({ status: 'pending', beforeDue: null, timeZone: ZONE });
    for (const minutes of [0, 2000, 'diez']) {
      expect(
        (await call('POST', `/tasks/${task.id}/reminder/snooze`, a, { minutes })).statusCode,
      ).toBe(422);
    }
  });

  it('preferences: a default reminder is added to tasks that get a date', async () => {
    const a = await signUp(app, 'ana');
    expect((await call('GET', '/me/preferences', a)).json().preferences).toEqual({
      defaultReminderMinutes: null,
      timeZone: null,
      email: null,
      accent: null,
    });
    expect(
      (await call('PATCH', '/me/preferences', a, { defaultReminderMinutes: 15 })).statusCode,
    ).toBe(422); // needs a zone
    const saved = await call('PATCH', '/me/preferences', a, {
      defaultReminderMinutes: 15,
      timeZone: ZONE,
    });
    expect(saved.json().preferences).toEqual({
      defaultReminderMinutes: 15,
      timeZone: ZONE,
      email: null,
      accent: null,
    });

    const created = await newTask(a, { dueDate: '2030-05-10', dueTime: '10:00' });
    expect(created.reminder).toMatchObject({ remindAt: '2030-05-10T15:45:00.000Z', beforeDue: 15 });
    const later = await newTask(a);
    expect(later.reminder).toBeNull();
    const patched = (await call('PATCH', `/tasks/${later.id}`, a, { dueDate: '2030-05-11' })).json()
      .task as Task;
    expect(patched.reminder).toMatchObject({ remindAt: '2030-05-11T14:45:00.000Z', beforeDue: 15 });
    // Past dates get none; turning the default off stops it.
    expect((await newTask(a, { dueDate: '2020-01-01' })).reminder).toBeNull();
    await call('PATCH', '/me/preferences', a, { defaultReminderMinutes: null });
    expect((await newTask(a, { dueDate: '2030-05-10' })).reminder).toBeNull();
    expect(
      (await call('PATCH', '/me/preferences', a, { defaultReminderMinutes: 99999 })).statusCode,
    ).toBe(422);
    expect((await call('PATCH', '/me/preferences', a, { timeZone: 'Marte/Base' })).statusCode).toBe(
      422,
    );
  });

  it('preferences: the app colour is kept for the web and the app', async () => {
    const a = await signUp(app, 'ana');
    const color = async (accent: unknown) => call('PATCH', '/me/preferences', a, { accent });
    expect((await color('#e91e63')).json().preferences.accent).toBe('#e91e63');
    expect((await call('GET', '/me/preferences', a)).json().preferences.accent).toBe('#e91e63');
    expect((await color('teal')).json().preferences.accent).toBe('teal');
    for (const bad of ['#E91E63', '#e91e6', 'pink', 'red; drop', 42, '']) {
      expect((await color(bad)).statusCode, String(bad)).toBe(422);
    }
    expect((await color(null)).json().preferences.accent).toBeNull();
    // Other preferences leave the colour alone.
    await color('#336699');
    await call('PATCH', '/me/preferences', a, { email: 'ana@example.com' });
    expect((await call('GET', '/me/preferences', a)).json().preferences.accent).toBe('#336699');
  });

  it('a recurring task carries a relative reminder to the next date', async () => {
    const a = await signUp(app, 'ana');
    const task = await newTask(a, {
      dueDate: '2030-05-10',
      dueTime: '10:00',
      recurrence: { unit: 'day' },
    });
    await call('PUT', `/tasks/${task.id}/reminder`, a, { beforeDue: 60, timeZone: ZONE });
    await call('PATCH', `/tasks/${task.id}`, a, { completed: true });
    const all = (await call('GET', `/lists/${await firstList(a)}/tasks`, a)).json().tasks as Task[];
    const next = all.find((x) => x.id !== task.id)!;
    expect(next.reminder).toMatchObject({ remindAt: '2030-05-11T15:00:00.000Z', beforeDue: 60 });
  });
});
