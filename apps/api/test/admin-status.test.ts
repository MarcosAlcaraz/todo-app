import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GOOD_PASSWORD,
  TEST_ORIGIN,
  baseUrl,
  bearerFor,
  buildTestApp,
  cookieHeader,
  createTestDb,
  createUser,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('disable and enable users', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let adminId: string;
  let headers: Record<string, string>;

  const act = (id: string, action: 'disable' | 'enable') =>
    app.inject({ method: 'POST', url: `/api/v1/admin/users/${id}/${action}`, headers });
  const webLogin = (username: string) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username, password: GOOD_PASSWORD },
    });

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
    adminId = (await createUser(t.db, 'boss', { role: 'admin' })).id;
    headers = await bearerFor(app, 'boss');
  });

  it('disables a user: login 403, previous token and cookie stop working', async () => {
    const user = await createUser(t.db, 'carol');
    const token = await bearerFor(app, 'carol');
    const cookie = cookieHeader((await webLogin('carol')).headers['set-cookie']);

    const res = await act(user.id, 'disable');
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ username: 'carol', status: 'disabled' });

    const login = await webLogin('carol');
    expect(login.statusCode).toBe(403);
    expect(login.json().error).toBe('account_disabled');
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/me', headers: token })).statusCode,
    ).toBe(401);
    const viaCookie = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: TEST_ORIGIN },
    });
    expect(viaCookie.statusCode).toBe(401);
  });

  it('re-enables a user, who can sign in again but gets no old credentials back', async () => {
    const user = await createUser(t.db, 'carol');
    const token = await bearerFor(app, 'carol');
    await act(user.id, 'disable');
    const res = await act(user.id, 'enable');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.status).toBe('active');
    expect((await webLogin('carol')).statusCode).toBe(200);
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/me', headers: token })).statusCode,
    ).toBe(401);
  });

  it('answers 409 when disabling oneself and 404 for an unknown user', async () => {
    const self = await act(adminId, 'disable');
    expect(self.statusCode).toBe(409);
    expect(self.json().error).toBe('cannot_target_self');
    expect((await act('00000000-0000-4000-8000-000000000000', 'disable')).statusCode).toBe(404);
    expect((await act('00000000-0000-4000-8000-000000000000', 'enable')).statusCode).toBe(404);
  });
});
