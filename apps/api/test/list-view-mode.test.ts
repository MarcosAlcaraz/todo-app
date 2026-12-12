import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  baseUrl,
  buildTestApp,
  cookieHeader,
  createTestDb,
  GOOD_PASSWORD,
  signUp,
  TEST_ORIGIN,
  type TestDb,
} from './helpers.js';

type Auth = { cookie: string; origin: string };

describe.skipIf(!baseUrl)('list viewMode API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, auth?: Auth, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const firstList = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0] as { id: string; viewMode: string };

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('starts as free and persists across sessions (AC-40.4.4)', async () => {
    const a = await signUp(app, 'ana');
    const list = await firstList(a);
    expect(list.viewMode).toBe('free');
    const patched = await call('PATCH', `/lists/${list.id}`, a, { viewMode: 'tag' });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().list.viewMode).toBe('tag');
    // Another device: a fresh session of the same user.
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'ana', password: GOOD_PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    const other = { cookie: cookieHeader(login.headers['set-cookie']), origin: TEST_ORIGIN };
    expect(other.cookie).not.toBe(a.cookie);
    expect((await firstList(other)).viewMode).toBe('tag');
  });

  it('leaves task positions untouched and keeps the mode when renaming', async () => {
    const a = await signUp(app, 'ana');
    const list = await firstList(a);
    for (const title of ['A', 'B', 'C']) {
      await call('POST', `/lists/${list.id}/tasks`, a, { title });
    }
    const positions = async () =>
      (await t.pool.query('SELECT id, position, updated_at FROM tasks ORDER BY id')).rows;
    const before = await positions();
    await call('PATCH', `/lists/${list.id}`, a, { viewMode: 'star' });
    expect(await positions()).toEqual(before);
    const renamed = await call('PATCH', `/lists/${list.id}`, a, { name: 'Casa' });
    expect(renamed.json().list).toMatchObject({ name: 'Casa', viewMode: 'star' });
    expect(await positions()).toEqual(before);
  });

  it('rejects bad input with 422, foreign lists with 404 and no session with 401', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const list = await firstList(a);
    expect((await call('PATCH', `/lists/${list.id}`, a, { viewMode: 'x' })).statusCode).toBe(422);
    expect((await call('PATCH', `/lists/${list.id}`, a, {})).statusCode).toBe(422);
    expect((await call('PATCH', `/lists/${list.id}`, a, { name: '  ' })).statusCode).toBe(422);
    expect((await firstList(a)).viewMode).toBe('free');
    expect((await call('PATCH', `/lists/${list.id}`, b, { viewMode: 'tag' })).statusCode).toBe(404);
    expect(
      (await call('PATCH', `/lists/${list.id}`, undefined, { viewMode: 'tag' })).statusCode,
    ).toBe(401);
  });
});
