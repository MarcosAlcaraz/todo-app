import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GOOD_PASSWORD,
  TEST_ORIGIN,
  baseUrl,
  buildTestApp,
  cookieHeader,
  createTestDb,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('web session: login, /me, logout', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const post = (url: string, payload?: Record<string, unknown>, headers = {}) =>
    app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers });
  const login = (username: string, password: string) => post('/auth/login', { username, password });
  const me = (cookie?: string) =>
    app.inject({ method: 'GET', url: '/api/v1/me', headers: cookie ? { cookie } : {} });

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
    await post('/auth/register', { username: 'ana_ruiz', password: GOOD_PASSWORD });
  });

  it('logs in with HttpOnly, Secure and SameSite=Lax cookie (AC-20.2.1)', async () => {
    const response = await login('ana_ruiz', GOOD_PASSWORD);
    expect(response.statusCode).toBe(200);
    const setCookie = String(response.headers['set-cookie']);
    expect(setCookie).toMatch(/^todo_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect((await me(cookieHeader(response.headers['set-cookie']))).statusCode).toBe(200);
  });

  it('answers a generic 401 that does not reveal whether the user exists (AC-20.2.4)', async () => {
    const wrongPassword = await login('ana_ruiz', 'wrong-password-1');
    const unknownUser = await login('nobody_here', 'wrong-password-1');
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownUser.statusCode).toBe(401);
    expect(unknownUser.json()).toEqual(wrongPassword.json());
  });

  it('locks the username with 429 and Retry-After after 5 failures (AC-20.2.5)', async () => {
    for (let i = 0; i < 5; i++)
      expect((await login('ana_ruiz', 'wrong-password-1')).statusCode).toBe(401);
    const locked = await login('ana_ruiz', 'wrong-password-1');
    expect(locked.statusCode).toBe(429);
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    // Even the right password waits for the window.
    expect((await login('ana_ruiz', GOOD_PASSWORD)).statusCode).toBe(429);
    // Until the lock expires.
    await t.pool.query("UPDATE login_throttle SET locked_until = now() - interval '1 second'");
    expect((await login('ana_ruiz', GOOD_PASSWORD)).statusCode).toBe(200);
  });

  it('invalidates the session on logout so /me answers 401 (AC-20.2.6)', async () => {
    const cookie = cookieHeader((await login('ana_ruiz', GOOD_PASSWORD)).headers['set-cookie']);
    const out = await post('/auth/logout', undefined, { cookie, origin: TEST_ORIGIN });
    expect(out.statusCode).toBe(204);
    expect((await me(cookie)).statusCode).toBe(401);
    expect((await me()).statusCode).toBe(401);
  });

  it('session probe answers 200 with user null when signed out and the user when signed in', async () => {
    const session = (cookie?: string) =>
      app.inject({
        method: 'GET',
        url: '/api/v1/auth/session',
        headers: cookie ? { cookie } : {},
      });
    const anonymous = await session();
    expect(anonymous.statusCode).toBe(200);
    expect(anonymous.json()).toEqual({ user: null });
    const cookie = cookieHeader((await login('ana_ruiz', GOOD_PASSWORD)).headers['set-cookie']);
    const signedIn = await session(cookie);
    expect(signedIn.statusCode).toBe(200);
    expect(signedIn.json().user).toMatchObject({ username: 'ana_ruiz', role: 'user' });
  });

  it('rejects state-changing requests with a session cookie and a foreign Origin (A-016)', async () => {
    const cookie = cookieHeader((await login('ana_ruiz', GOOD_PASSWORD)).headers['set-cookie']);
    expect((await post('/auth/logout', undefined, { cookie })).statusCode).toBe(403);
    expect(
      (await post('/auth/logout', undefined, { cookie, origin: 'https://evil.example' }))
        .statusCode,
    ).toBe(403);
    expect((await me(cookie)).statusCode).toBe(200);
  });
});
