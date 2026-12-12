import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

describe.skipIf(!baseUrl)('import and export', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    auth: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  async function seed(a: Auth) {
    const inbox = (await call('GET', '/lists', a)).json().lists[0].id as string;
    const work = (await call('POST', '/lists', a, { name: 'Trabajo' })).json().list.id as string;
    await call('PATCH', `/lists/${work}`, a, { color: '#43a047' });
    const sub = (await call('POST', '/lists', a, { name: 'Informes' })).json().list.id as string;
    await call('PATCH', `/lists/${sub}`, a, { parentId: work });
    const tag = (await call('POST', '/tags', a, { name: 'Urgente', color: '#e53935' })).json().tag
      .id as string;
    const task = (
      await call('POST', `/lists/${work}/tasks`, a, {
        title: '=SUM(1) "informe", final',
        notes: 'Con notas',
        dueDate: '2030-05-10',
        dueTime: '10:00',
        priority: 2,
        recurrence: { unit: 'week', interval: 1, weekdays: [1, 3] },
      })
    ).json().task.id as string;
    await call('PUT', `/tasks/${task}/tags`, a, { tagIds: [tag] });
    await call('POST', `/tasks/${task}/subtasks`, a, { title: 'Borrador' });
    await call('PUT', `/tasks/${task}/reminder`, a, {
      beforeDue: 60,
      timeZone: 'America/Mexico_City',
    });
    const done = (await call('POST', `/lists/${inbox}/tasks`, a, { title: 'Hecha' })).json().task
      .id as string;
    await call('PATCH', `/tasks/${done}`, a, { completed: true, starred: true });
  }

  it('exports everything and imports it into another account', async () => {
    const a = await signUp(app, 'ana');
    await seed(a);
    const res = await call('GET', '/me/export', a);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="its-done-\d{4}-\d{2}-\d{2}\.json"/,
    );
    const file = res.json();
    expect(file).toMatchObject({ format: 'its-done-export', version: 1 });
    expect(file.lists.map((l: { name: string }) => l.name)).toEqual([
      'Tareas',
      'Trabajo',
      'Informes',
    ]);
    expect(file.lists[0]).toMatchObject({ inbox: true, parent: null });
    expect(file.lists[2]).toMatchObject({ parent: 1 });
    expect(file.lists[1]).toMatchObject({ color: '#43a047' });
    expect(file.lists[1].tasks[0]).toMatchObject({
      notes: 'Con notas',
      dueTime: '10:00',
      priority: 2,
      recurrence: { unit: 'week', interval: 1, weekdays: [1, 3] },
      tags: ['Urgente'],
      subtasks: [{ title: 'Borrador', completed: false }],
      reminder: { beforeDue: 60, timeZone: 'America/Mexico_City' },
    });
    expect(file.lists[0].tasks[0]).toMatchObject({
      title: 'Hecha',
      completed: true,
      starred: true,
    });

    const b = await signUp(app, 'beto');
    await call('POST', '/tags', b, { name: 'urgente', color: '#1e88e5' }); // reused by name
    const imported = await call('POST', '/me/import', b, file);
    expect(imported.statusCode).toBe(201);
    expect(imported.json().result).toEqual({
      lists: 3,
      tasks: 2,
      subtasks: 1,
      tags: 0,
      reminders: 1,
    });

    const again = (await call('GET', '/me/export', b)).json();
    // Beto keeps his own Inbox; the imported one is a normal list.
    expect(again.lists.map((l: { name: string; inbox: boolean }) => [l.name, l.inbox])).toEqual([
      ['Tareas', true],
      ['Tareas', false],
      ['Trabajo', false],
      ['Informes', false],
    ]);
    expect(again.lists[3].parent).toBe(2);
    const task = again.lists[2].tasks[0];
    expect(task).toMatchObject({
      title: file.lists[1].tasks[0].title,
      tags: ['urgente'],
      reminder: { beforeDue: 60, remindAt: file.lists[1].tasks[0].reminder.remindAt },
      recurrence: { unit: 'week', weekdays: [1, 3] },
    });
    expect(again.lists[1].tasks[0]).toMatchObject({
      completed: true,
      completedAt: file.lists[0].tasks[0].completedAt,
    });
  });

  it('exports CSV that spreadsheets read safely', async () => {
    const a = await signUp(app, 'ana');
    await seed(a);
    const res = await call('GET', '/me/export?format=csv', a);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const lines = res.body
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lines[0]).toBe(
      'list,title,notes,completed,completed_at,starred,due_date,due_time,start_date,someday,priority,tags,subtasks',
    );
    expect(lines).toHaveLength(3);
    // A leading '=' is defused and quotes are doubled.
    expect(lines.some((l) => l.startsWith(`Trabajo,"'=SUM(1) ""informe"", final"`))).toBe(true);
    expect((await call('GET', '/me/export?format=xml', a)).statusCode).toBe(422);
  });

  it('rejects bad files without importing anything', async () => {
    const a = await signUp(app, 'ana');
    const base = { format: 'its-done-export', version: 1, exportedAt: '', tags: [] };
    const bad = [
      { ...base, format: 'otro' },
      { ...base, version: 2 },
      { ...base, lists: [{ name: '', tasks: [] }] },
      { ...base, lists: [{ name: 'A', tasks: [{ title: 'x', dueTime: '10:00' }] }] },
      { ...base, lists: [{ name: 'A', parent: 0, tasks: [] }] },
      {
        ...base,
        lists: [
          { name: 'A', tasks: [] },
          { name: 'B', parent: 0, tasks: [] },
          { name: 'C', parent: 1, tasks: [] },
        ],
      },
      { ...base, lists: [{ name: 'A', tasks: [{ title: 'ok' }, { title: '' }] }] },
    ];
    for (const file of bad) {
      expect((await call('POST', '/me/import', a, file)).statusCode).toBe(422);
    }
    const tooMany = {
      ...base,
      lists: Array.from({ length: 100 }, (_, i) => ({ name: `L${i}`, tasks: [] })),
    };
    const res = await call('POST', '/me/import', a, tooMany);
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('quota_exceeded');
    expect((await call('GET', '/lists', a)).json().lists).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/export' })).statusCode).toBe(401);
  });

  it('skips reminders that can no longer ring', async () => {
    const a = await signUp(app, 'ana');
    const file = {
      format: 'its-done-export',
      version: 1,
      exportedAt: '',
      tags: [],
      lists: [
        {
          name: 'A',
          tasks: [
            {
              title: 'pasado',
              reminder: { remindAt: '2020-01-01T10:00:00Z', timeZone: 'UTC', beforeDue: null },
            },
            {
              title: 'futuro',
              reminder: { remindAt: '2099-01-01T10:00:00Z', timeZone: 'UTC', beforeDue: null },
            },
            {
              title: 'hecha',
              completed: true,
              reminder: { remindAt: '2099-01-01T10:00:00Z', timeZone: 'UTC', beforeDue: null },
            },
            {
              title: 'sin zona',
              reminder: { remindAt: '2099-01-01T10:00:00Z', timeZone: 'Marte', beforeDue: null },
            },
          ],
        },
      ],
    };
    const res = await call('POST', '/me/import', a, file);
    expect(res.json().result).toMatchObject({ tasks: 4, reminders: 1 });
  });
});
