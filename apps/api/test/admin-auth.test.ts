import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GOOD_PASSWORD,
  TEST_ORIGIN,
  baseUrl,
  buildTestApp,
  cookieHeader,
  createTestDb,
  createUser,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('admin panel session', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const adminLogin = (username: string, password = GOOD_PASSWORD) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/admin/login',
      payload: { username, password },
    });
  const sessionCount = async () =>
    Number((await t.pool.query('SELECT count(*) c FROM sessions')).rows[0].c);

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('signs an admin in with the admin cookie for 8 hours and reads/ends the session', async () => {
    await createUser(t.db, 'boss', { role: 'admin' });
    const res = await adminLogin('boss');
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ username: 'boss', role: 'admin' });
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/^todo_admin_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    const row = (
      await t.pool.query(`SELECT kind, extract(epoch from (expires_at - now())) AS s FROM sessions`)
    ).rows[0];
    expect(row.kind).toBe('admin');
    expect(Number(row.s)).toBeGreaterThan(7.9 * 3600);
    expect(Number(row.s)).toBeLessThanOrEqual(8 * 3600);

    const cookie = cookieHeader(res.headers['set-cookie']);
    const session = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/admin/session',
      headers: { cookie },
    });
    expect(session.json().user.username).toBe('boss');
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/admin/session' })).json()).toEqual(
      { user: null },
    );

    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/admin/logout',
      headers: { cookie, origin: TEST_ORIGIN },
    });
    expect(logout.statusCode).toBe(204);
    expect(await sessionCount()).toBe(0);
  });

  it('answers 403 forbidden to a regular user and creates no session', async () => {
    await createUser(t.db, 'plain');
    const res = await adminLogin('plain');
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('forbidden');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await sessionCount()).toBe(0);
    expect((await adminLogin('plain', 'wrong-password-here')).statusCode).toBe(401);
  });

  it('answers 403 to an admin who must change the password', async () => {
    await createUser(t.db, 'boss', { role: 'admin' });
    await t.pool.query(
      `UPDATE users SET must_change_password = true, temp_password_expires_at = now() + interval '1 hour'`,
    );
    const res = await adminLogin('boss');
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('password_change_required');
    expect(await sessionCount()).toBe(0);
  });

  it('guards /admin/* with the admin cookie, requires Origin, and still accepts the web session', async () => {
    await createUser(t.db, 'boss', { role: 'admin' });
    const cookie = cookieHeader((await adminLogin('boss')).headers['set-cookie']);
    const ping = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/ping',
      headers: { cookie },
    });
    expect(ping.statusCode).toBe(200);

    const noOrigin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/admin/logout',
      headers: { cookie },
    });
    expect(noOrigin.statusCode).toBe(403);
    expect(noOrigin.json().error).toBe('forbidden_origin');

    const web = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'boss', password: GOOD_PASSWORD },
    });
    const webCookie = cookieHeader(web.headers['set-cookie']);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/admin/ping',
          headers: { cookie: webCookie },
        })
      ).statusCode,
    ).toBe(200);
  });
});
