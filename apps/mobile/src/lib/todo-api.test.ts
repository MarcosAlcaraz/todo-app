import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from './api';
import { createMemoryTokenStore } from './token-store';
import { createTodoApi } from './todo-api';

interface Call {
  method: string;
  url: string;
  auth?: string;
  body?: unknown;
}

/** Records every call and answers with `reply(method, path)`; status 204 has no body. */
function setup(reply: (method: string, path: string) => { status: number; body?: unknown }) {
  const calls: Call[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const method = init?.method ?? 'GET';
    calls.push({
      method,
      url: url.replace('https://todo.test/api/v1', ''),
      auth: headers.Authorization,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const { status, body } = reply(method, new URL(url).pathname.replace('/api/v1', ''));
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = createApiClient({
    baseUrl: () => 'https://todo.test',
    store: createMemoryTokenStore({ accessToken: 'a1', refreshToken: 'r1' }),
    fetch,
  });
  return { calls, todo: createTodoApi(client) };
}

const list = { id: 'l1', name: 'Casa', viewMode: 'free', position: 'a', createdAt: 'x' };
const task = { id: 't1', listId: 'l1', title: 'Pan' };
const ok = (body?: unknown) => ({ status: body === undefined ? 204 : 200, body });

describe('todo API (mobile)', () => {
  it('reads, creates, renames and deletes lists with the bearer token', async () => {
    const { calls, todo } = setup((method) =>
      method === 'DELETE' ? ok() : method === 'GET' ? ok({ lists: [list] }) : ok({ list }),
    );
    expect(await todo.lists.all()).toEqual([list]);
    expect(await todo.lists.create('Casa')).toEqual(list);
    await todo.lists.rename('l1', 'Hogar');
    await todo.lists.remove('l1');
    expect(calls).toEqual([
      { method: 'GET', url: '/lists', auth: 'Bearer a1', body: undefined },
      { method: 'POST', url: '/lists', auth: 'Bearer a1', body: { name: 'Casa' } },
      { method: 'PATCH', url: '/lists/l1', auth: 'Bearer a1', body: { name: 'Hogar' } },
      { method: 'DELETE', url: '/lists/l1', auth: 'Bearer a1', body: undefined },
    ]);
  });

  it('searches tasks only with a non-blank query, optionally including completed ones', async () => {
    const { calls, todo } = setup(() => ok({ tasks: [task] }));
    await todo.tasks.of('l1');
    await todo.tasks.of('l1', { q: '   ', includeCompleted: true });
    await todo.tasks.of('l1', { q: 'pan y leche' });
    await todo.tasks.of('l1', { q: 'pan', includeCompleted: true });
    expect(calls.map((c) => c.url)).toEqual([
      '/lists/l1/tasks',
      '/lists/l1/tasks',
      '/lists/l1/tasks?q=pan%20y%20leche',
      '/lists/l1/tasks?q=pan&includeCompleted=true',
    ]);
  });

  it('creates, updates, moves, tags and deletes tasks', async () => {
    const { calls, todo } = setup((method) => (method === 'DELETE' ? ok() : ok({ task })));
    await todo.tasks.create('l1', 'Pan');
    await todo.tasks.update('t1', { completed: true });
    await todo.tasks.update('t1', { starred: true });
    await todo.tasks.update('t1', { listId: 'l2' });
    await todo.tasks.setTags('t1', ['g1', 'g2']);
    await todo.tasks.remove('t1');
    expect(calls.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['POST', '/lists/l1/tasks', { title: 'Pan' }],
      ['PATCH', '/tasks/t1', { completed: true }],
      ['PATCH', '/tasks/t1', { starred: true }],
      ['PATCH', '/tasks/t1', { listId: 'l2' }],
      ['PUT', '/tasks/t1/tags', { tagIds: ['g1', 'g2'] }],
      ['DELETE', '/tasks/t1', undefined],
    ]);
  });

  it('sets and removes a reminder', async () => {
    const { calls, todo } = setup((method) => (method === 'DELETE' ? ok() : ok({ task })));
    const input = { remindAt: '2026-12-20T15:30:00.000Z', timeZone: 'America/Mexico_City' };
    expect(await todo.reminders.set('t1', input)).toEqual(task);
    await todo.reminders.remove('t1');
    expect(calls.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['PUT', '/tasks/t1/reminder', input],
      ['DELETE', '/tasks/t1/reminder', undefined],
    ]);
  });

  it('manages subtasks and tags', async () => {
    const subtask = { id: 's1', taskId: 't1', title: 'Harina', completed: false };
    const tag = { id: 'g1', name: 'Súper', color: '#43a047', createdAt: 'x' };
    const { calls, todo } = setup((method, path) => {
      if (method === 'DELETE') return ok();
      if (path === '/tags') return method === 'GET' ? ok({ tags: [tag] }) : ok({ tag });
      return method === 'GET' ? ok({ subtasks: [subtask] }) : ok({ subtask });
    });
    expect(await todo.subtasks.of('t1')).toEqual([subtask]);
    await todo.subtasks.create('t1', 'Harina');
    await todo.subtasks.update('s1', { completed: true });
    await todo.subtasks.remove('s1');
    expect(await todo.tags.all()).toEqual([tag]);
    expect(await todo.tags.create({ name: 'Súper', color: '#43a047' })).toEqual(tag);
    expect(calls.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['GET', '/tasks/t1/subtasks', undefined],
      ['POST', '/tasks/t1/subtasks', { title: 'Harina' }],
      ['PATCH', '/subtasks/s1', { completed: true }],
      ['DELETE', '/subtasks/s1', undefined],
      ['GET', '/tags', undefined],
      ['POST', '/tags', { name: 'Súper', color: '#43a047' }],
    ]);
  });

  it('escapes ids in the path', async () => {
    const { calls, todo } = setup(() => ok({ task }));
    await todo.tasks.get('../me');
    expect(calls[0]?.url).toBe('/tasks/..%2Fme');
  });

  it('surfaces the API error code', async () => {
    const { todo } = setup(() => ({ status: 422, body: { error: 'quota_exceeded' } }));
    const error = await todo.lists.create('Otra').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, code: 'quota_exceeded' });
  });

  it('calls the shared-lists routes: members, invite, leave, invitations, assign', async () => {
    const member = {
      userId: 'u2',
      username: 'beto',
      email: null,
      role: 'member',
      status: 'pending',
    };
    const { calls, todo } = setup((method, path) => {
      if (path === '/lists/l1/members' && method === 'GET')
        return { status: 200, body: { members: [member] } };
      if (path === '/lists/l1/members') return { status: 201, body: { member } };
      if (path === '/me/invitations') return { status: 200, body: { invitations: [] } };
      if (path === '/tasks/t1') return { status: 200, body: { task: { id: 't1' } } };
      return { status: 204 };
    });
    expect(await todo.lists.members('l1')).toEqual([member]);
    expect(await todo.lists.invite('l1', 'beto@example.com')).toEqual(member);
    await todo.lists.removeMember('l1', 'u2');
    expect(await todo.invitations.all()).toEqual([]);
    await todo.invitations.accept('l9');
    await todo.tasks.update('t1', { assigneeId: 'u2' });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /lists/l1/members',
      'POST /lists/l1/members',
      'DELETE /lists/l1/members/u2',
      'GET /me/invitations',
      'POST /me/invitations/l9/accept',
      'PATCH /tasks/t1',
    ]);
    expect(calls[1]!.body).toEqual({ identifier: 'beto@example.com' });
    expect(calls[5]!.body).toEqual({ assigneeId: 'u2' });
  });

  it('calls the routes that move tasks and subtasks between levels', async () => {
    const { calls, todo } = setup((_method, path) => {
      if (path === '/lists/l1/subtasks') return { status: 200, body: { subtasks: [] } };
      if (path === '/tasks/t1/nest' || path === '/subtasks/s1/move')
        return { status: 200, body: { subtask: { id: 's1' } } };
      return { status: 200, body: { task: { id: 't1' } } };
    });
    expect(await todo.subtasks.ofList('l1')).toEqual([]);
    expect(await todo.tasks.move('t1', null)).toEqual({ id: 't1' });
    expect(await todo.tasks.nest('t1', { parentId: 't2', beforeId: 's2' })).toEqual({ id: 's1' });
    expect(await todo.subtasks.move('s1', { taskId: 't2', beforeId: null })).toEqual({ id: 's1' });
    expect(await todo.subtasks.promote('s1', { beforeId: 't3' })).toEqual({ id: 't1' });
    expect(calls.map((c) => [`${c.method} ${c.url}`, c.body])).toEqual([
      ['GET /lists/l1/subtasks', undefined],
      ['POST /tasks/t1/move', { beforeId: null }],
      ['POST /tasks/t1/nest', { parentId: 't2', beforeId: 's2' }],
      ['POST /subtasks/s1/move', { taskId: 't2', beforeId: null }],
      ['POST /subtasks/s1/promote', { beforeId: 't3' }],
    ]);
  });
});
