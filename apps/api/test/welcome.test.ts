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

describe.skipIf(!baseUrl)('welcome screen state (AC-60.1.2)', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const post = (url: string, payload?: Record<string, unknown>, headers = {}) =>
    app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers });
  const login = () => post('/auth/login', { username: 'ana_ruiz', password: GOOD_PASSWORD });
  const dismiss = (cookie?: string) =>
    post('/me/welcome/dismiss', undefined, cookie ? { cookie, origin: TEST_ORIGIN } : {});
  const dismissedAt = async () =>
    (await t.pool.query('SELECT welcome_dismissed_at FROM users')).rows[0].welcome_dismissed_at;

  let cookie: string;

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
    const registered = await post('/auth/register', {
      username: 'ana_ruiz',
      password: GOOD_PASSWORD,
    });
    expect(registered.json().user.welcomeDismissed).toBe(false);
    cookie = cookieHeader(registered.headers['set-cookie']);
  });

  it('dismisses the welcome, idempotently, and keeps it after logout and a new login', async () => {
    const first = await dismiss(cookie);
    expect(first.statusCode).toBe(200);
    expect(first.json().user).toMatchObject({ username: 'ana_ruiz', welcomeDismissed: true });
    const stored = await dismissedAt();
    expect(stored).toBeInstanceOf(Date);

    const second = await dismiss(cookie);
    expect(second.statusCode).toBe(200);
    expect(second.json().user.welcomeDismissed).toBe(true);
    expect((await dismissedAt()).getTime()).toBe(stored.getTime());

    await post('/auth/logout', undefined, { cookie, origin: TEST_ORIGIN });
    const again = await login();
    expect(again.json().user.welcomeDismissed).toBe(true);
    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: cookieHeader(again.headers['set-cookie']) },
    });
    expect(me.json().user.welcomeDismissed).toBe(true);
  });

  it('requires a session', async () => {
    const response = await dismiss();
    expect(response.statusCode).toBe(401);
    expect(await dismissedAt()).toBeNull();
  });
});
