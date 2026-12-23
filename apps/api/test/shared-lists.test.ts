import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  baseUrl,
  bearerFor,
  buildTestApp,
  createTestDb,
  createUser,
  signUp,
  type TestDb,
} from './helpers.js';

type Auth = Record<string, string>;
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** shared-lists: invitations, list-based access, personal reminders, assignment, account deletion. */
describe.skipIf(!baseUrl)('shared lists', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let ana: Auth;
  let beto: Auth;
  let ids: { ana: string; beto: string };

  const call = (method: Method, url: string, auth: Auth, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const userId = async (username: string) =>
    (await t.pool.query('SELECT id FROM users WHERE username = $1', [username])).rows[0]
      .id as string;
  const newList = async (auth: Auth, name = 'Casa') =>
    (await call('POST', '/lists', auth, { name })).json().list as { id: string };
  const newTask = async (auth: Auth, listId: string, extra: object = {}) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title: 'Comprar pan', ...extra })).json()
      .task as { id: string; assignee: unknown };
  /** Ana owns «Casa» and Beto has accepted the invitation. */
  const sharedList = async () => {
    const list = await newList(ana);
    expect(
      (await call('POST', `/lists/${list.id}/members`, ana, { identifier: 'beto' })).statusCode,
    ).toBe(201);
    expect((await call('POST', `/me/invitations/${list.id}/accept`, beto)).statusCode).toBe(204);
    return list;
  };

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(async () => {
    await t.truncate();
    ana = await signUp(app, 'ana');
    beto = await signUp(app, 'beto');
    ids = { ana: await userId('ana'), beto: await userId('beto') };
  });

  it('stores the email encrypted, unique per server (C1.1, C1.3)', async () => {
    const saved = await call('PATCH', '/me/preferences', ana, { email: ' Ana@Example.com ' });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().preferences.email).toBe('ana@example.com');
    const row = (
      await t.pool.query('SELECT email_enc, email_hash FROM users WHERE id = $1', [ids.ana])
    ).rows[0];
    expect(`${row.email_enc}${row.email_hash}`).not.toContain('example');
    const taken = await call('PATCH', '/me/preferences', beto, { email: 'ANA@example.com' });
    expect(taken.statusCode).toBe(409);
    expect(taken.json().error).toBe('email_taken');
    expect((await call('PATCH', '/me/preferences', beto, { email: 'nope' })).statusCode).toBe(422);
  });

  it('invites by email or username; unknown people, self and the inbox are refused (C2.1, C2.2)', async () => {
    await call('PATCH', '/me/preferences', beto, { email: 'beto@example.com' });
    const list = await newList(ana);
    const invited = await call('POST', `/lists/${list.id}/members`, ana, {
      identifier: 'BETO@example.com',
    });
    expect(invited.statusCode).toBe(201);
    expect(invited.json().member).toMatchObject({ username: 'beto', status: 'pending' });
    expect(
      (await call('POST', `/lists/${list.id}/members`, ana, { identifier: 'beto' })).json().error,
    ).toBe('already_member');
    const unknown = await call('POST', `/lists/${list.id}/members`, ana, {
      identifier: 'nadie@example.com',
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().error).toBe('user_not_found');
    expect(
      (await call('POST', `/lists/${list.id}/members`, ana, { identifier: 'ana' })).json().error,
    ).toBe('cannot_invite_self');
    const inbox = (await call('GET', '/lists', ana))
      .json()
      .lists.find((l: { inbox: boolean }) => l.inbox);
    expect(
      (await call('POST', `/lists/${inbox.id}/members`, ana, { identifier: 'beto' })).json().error,
    ).toBe('inbox_not_shareable');
  });

  it('a pending invitation gives no access; accepting adds the list (C3.2, C9.2)', async () => {
    const list = await newList(ana);
    await newTask(ana, list.id);
    await call('POST', `/lists/${list.id}/members`, ana, { identifier: 'beto' });
    expect((await call('GET', `/lists/${list.id}`, beto)).statusCode).toBe(404);
    expect((await call('GET', `/lists/${list.id}/tasks`, beto)).statusCode).toBe(404);
    const pending = (await call('GET', '/me/invitations', beto)).json().invitations;
    expect(pending).toEqual([
      expect.objectContaining({ listId: list.id, listName: 'Casa', invitedBy: 'ana' }),
    ]);

    expect((await call('POST', `/me/invitations/${list.id}/accept`, beto)).statusCode).toBe(204);
    const mine = (await call('GET', '/lists', beto)).json().lists;
    expect(mine.find((l: { id: string }) => l.id === list.id)).toMatchObject({
      role: 'member',
      ownerName: 'ana',
      memberCount: 1,
      parentId: null,
    });
    expect((await call('GET', '/me/invitations', beto)).json().invitations).toEqual([]);
  });

  it('members share tasks but keep their own reminders (C4.1, C4.2)', async () => {
    const list = await sharedList();
    const task = await newTask(beto, list.id);
    const seen = (await call('GET', `/lists/${list.id}/tasks`, ana)).json().tasks;
    expect(seen.map((x: { id: string }) => x.id)).toEqual([task.id]);
    expect((await call('PATCH', `/tasks/${task.id}`, ana, { completed: true })).statusCode).toBe(
      200,
    );
    expect((await call('GET', `/tasks/${task.id}`, beto)).json().task.completed).toBe(true);

    const other = await newTask(ana, list.id);
    const at = new Date(Date.now() + 86_400_000).toISOString();
    await call('PUT', `/tasks/${other.id}/reminder`, beto, { remindAt: at, timeZone: 'UTC' });
    expect((await call('GET', `/tasks/${other.id}`, beto)).json().task.reminder).not.toBeNull();
    expect((await call('GET', `/tasks/${other.id}`, ana)).json().task.reminder).toBeNull();
  });

  it('members cannot rename, delete, reset or invite; they can archive for themselves (C5.3)', async () => {
    const list = await sharedList();
    expect((await call('PATCH', `/lists/${list.id}`, beto, { name: 'Mía' })).statusCode).toBe(404);
    expect((await call('DELETE', `/lists/${list.id}`, beto)).statusCode).toBe(404);
    expect((await call('POST', `/lists/${list.id}/reset`, beto)).statusCode).toBe(404);
    expect(
      (await call('POST', `/lists/${list.id}/members`, beto, { identifier: 'ana' })).statusCode,
    ).toBe(404);
    const archived = await call('PATCH', `/lists/${list.id}`, beto, { archived: true });
    expect(archived.json().list.archived).toBe(true);
    expect((await call('GET', `/lists/${list.id}`, ana)).json().list.archived).toBe(false);
  });

  it('assigns only to people of the list; leaving unassigns and drops reminders (C6.4)', async () => {
    const list = await sharedList();
    await createUser(t.db, 'carla');
    const carla = await userId('carla');
    const task = await newTask(ana, list.id);
    expect(
      (await call('PATCH', `/tasks/${task.id}`, ana, { assigneeId: carla })).json().error,
    ).toBe('assignee_not_member');
    const assigned = await call('PATCH', `/tasks/${task.id}`, ana, { assigneeId: ids.beto });
    expect(assigned.json().task.assignee).toEqual({ id: ids.beto, username: 'beto' });
    const at = new Date(Date.now() + 86_400_000).toISOString();
    await call('PUT', `/tasks/${task.id}/reminder`, beto, { remindAt: at, timeZone: 'UTC' });

    expect((await call('DELETE', `/lists/${list.id}/members/${ids.beto}`, beto)).statusCode).toBe(
      204,
    );
    expect((await call('GET', `/tasks/${task.id}`, ana)).json().task.assignee).toBeNull();
    expect((await t.pool.query('SELECT count(*) c FROM reminders')).rows[0].c).toBe('0');
    expect((await call('GET', `/tasks/${task.id}`, beto)).statusCode).toBe(404);
  });

  it('«assigned» lists my pending tasks; Today hides tasks assigned to others (C7.1, C7.2)', async () => {
    const list = await sharedList();
    const today = new Date().toISOString().slice(0, 10);
    const mine = await newTask(ana, list.id, { title: 'Mía', dueDate: today });
    const his = await newTask(ana, list.id, { title: 'Suya', dueDate: today });
    await call('PATCH', `/tasks/${mine.id}`, ana, { assigneeId: ids.beto });
    await call('PATCH', `/tasks/${his.id}`, ana, { assigneeId: ids.ana });
    const assigned = (await call('GET', '/views/assigned', beto)).json().tasks;
    expect(assigned.map((x: { id: string }) => x.id)).toEqual([mine.id]);
    const betoToday = (await call('GET', `/views/today?today=${today}`, beto)).json().tasks;
    expect(betoToday.map((x: { id: string }) => x.id)).toEqual([mine.id]);
    const anaToday = (await call('GET', `/views/today?today=${today}`, ana)).json().tasks;
    expect(anaToday.map((x: { id: string }) => x.id)).toEqual([his.id]);
  });

  it('deleting a member keeps the tasks they created in other lists (C8.1)', async () => {
    const list = await sharedList();
    const task = await newTask(beto, list.id);
    await call('POST', `/tasks/${task.id}/subtasks`, beto, { title: 'Integral' });
    await createUser(t.db, 'boss', { role: 'admin' });
    const admin = await bearerFor(app, 'boss');
    const impact = await call('GET', `/admin/users/${ids.ana}/sharing`, admin);
    expect(impact.json().impact).toEqual({ sharedLists: 1, members: 1 });
    const removed = await call('DELETE', `/admin/users/${ids.beto}`, admin, {
      confirmUsername: 'beto',
    });
    expect(removed.statusCode).toBe(204);
    const kept = (await call('GET', `/tasks/${task.id}`, ana)).json().task;
    expect(kept).toMatchObject({ title: 'Comprar pan', subtaskTotal: 1 });
  });

  it('an outsider gets 404 on every route of a shared list (C9.1)', async () => {
    const list = await sharedList();
    const task = await newTask(ana, list.id);
    const sub = (await call('POST', `/tasks/${task.id}/subtasks`, ana, { title: 'Uno' })).json()
      .subtask as { id: string };
    await createUser(t.db, 'carla');
    const carla = await bearerFor(app, 'carla');
    const at = new Date(Date.now() + 86_400_000).toISOString();
    const routes: [Method, string, unknown?][] = [
      ['GET', `/lists/${list.id}`],
      ['PATCH', `/lists/${list.id}`, { archived: true }],
      ['DELETE', `/lists/${list.id}`],
      ['GET', `/lists/${list.id}/tasks`],
      ['POST', `/lists/${list.id}/tasks`, { title: 'X' }],
      ['GET', `/lists/${list.id}/members`],
      ['POST', `/lists/${list.id}/members`, { identifier: 'carla' }],
      ['DELETE', `/lists/${list.id}/members/${ids.beto}`],
      ['GET', `/tasks/${task.id}`],
      ['PATCH', `/tasks/${task.id}`, { completed: true }],
      ['POST', `/tasks/${task.id}/move`, { beforeId: null }],
      ['PUT', `/tasks/${task.id}/tags`, { tagIds: [] }],
      ['PUT', `/tasks/${task.id}/reminder`, { remindAt: at, timeZone: 'UTC' }],
      ['DELETE', `/tasks/${task.id}/reminder`],
      ['GET', `/tasks/${task.id}/subtasks`],
      ['POST', `/tasks/${task.id}/subtasks`, { title: 'X' }],
      ['PATCH', `/subtasks/${sub.id}`, { completed: true }],
      ['DELETE', `/subtasks/${sub.id}`],
      ['DELETE', `/tasks/${task.id}`],
    ];
    for (const [method, url, payload] of routes) {
      const res = await call(method, url, carla, payload);
      expect(`${method} ${url} → ${res.statusCode}`).toBe(`${method} ${url} → 404`);
    }
    const lists = (await call('GET', '/lists', carla)).json().lists;
    expect(lists.some((l: { id: string }) => l.id === list.id)).toBe(false);
    expect((await call('GET', `/tasks/${task.id}`, ana)).json().task.completed).toBe(false);
  });
});
