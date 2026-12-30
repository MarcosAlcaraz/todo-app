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

const NEW_PASSWORD = 'another-long-passphrase';

describe.skipIf(!baseUrl)('change password and forced change', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const webLogin = async (username: string, password = GOOD_PASSWORD) => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username, password },
    });
    return { res, cookie: cookieHeader(res.headers['set-cookie']) };
  };
  const change = (cookie: string, payload: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { cookie, origin: TEST_ORIGIN },
      payload,
    });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('rejects a wrong current password (401) and a weak new one (422)', async () => {
    await createUser(t.db, 'carol');
    const { cookie } = await webLogin('carol');
    expect(
      (await change(cookie, { currentPassword: 'nope-nope-nope', newPassword: NEW_PASSWORD }))
        .statusCode,
    ).toBe(401);
    expect(
      (await change(cookie, { currentPassword: GOOD_PASSWORD, newPassword: 'short' })).statusCode,
    ).toBe(422);
  });

  it('changes the password, keeps the current session and closes the others', async () => {
    await createUser(t.db, 'carol');
    const first = await webLogin('carol');
    const second = await webLogin('carol');
    const res = await change(first.cookie, {
      currentPassword: GOOD_PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(res.statusCode).toBe(204);

    const me = (cookie: string) =>
      app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });
    expect((await me(first.cookie)).statusCode).toBe(200);
    expect((await me(second.cookie)).statusCode).toBe(401);
    expect((await webLogin('carol')).res.statusCode).toBe(401);
    expect((await webLogin('carol', NEW_PASSWORD)).res.statusCode).toBe(200);
  });

  it('limits a must-change account to /me and change-password until it changes it', async () => {
    await createUser(t.db, 'boss', { role: 'admin' });
    await t.pool.query(
      `UPDATE users SET must_change_password = true, temp_password_expires_at = now() + interval '1 hour'`,
    );
    const headers = await bearerFor(app, 'boss');
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers });
    expect(me.json().user.mustChangePassword).toBe(true);
    const blocked = await app.inject({ method: 'GET', url: '/api/v1/admin/ping', headers });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error).toBe('password_change_required');

    const done = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers,
      payload: { currentPassword: GOOD_PASSWORD, newPassword: NEW_PASSWORD },
    });
    expect(done.statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/admin/ping', headers })).statusCode,
    ).toBe(200);
    const row = (
      await t.pool.query('SELECT must_change_password m, temp_password_expires_at e FROM users')
    ).rows[0];
    expect(row).toEqual({ m: false, e: null });
  });

  it('answers 401 when a temporary password has expired', async () => {
    await createUser(t.db, 'carol');
    await t.pool.query(
      `UPDATE users SET must_change_password = true, temp_password_expires_at = now() - interval '1 minute'`,
    );
    expect((await webLogin('carol')).res.statusCode).toBe(401);
  });

  it('changes the username with the password; login follows the new name', async () => {
    await createUser(t.db, 'carol');
    await createUser(t.db, 'dave');
    const { cookie } = await webLogin('carol');
    const rename = (username: string, currentPassword = GOOD_PASSWORD) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/change-username',
        headers: { cookie, origin: TEST_ORIGIN },
        payload: { username, currentPassword },
      });
    expect((await rename('caro', 'nope-nope-nope')).statusCode).toBe(401);
    expect((await rename('no válido')).statusCode).toBe(422);
    const taken = await rename('dave');
    expect([taken.statusCode, taken.json().error]).toEqual([409, 'username_taken']);
    const done = await rename(' Caro.Lina ');
    expect(done.statusCode).toBe(200);
    expect(done.json().user.username).toBe('caro.lina');
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });
    expect(me.json().user.username).toBe('caro.lina');
    expect((await webLogin('carol')).res.statusCode).toBe(401);
    expect((await webLogin('caro.lina')).res.statusCode).toBe(200);
  });
});
