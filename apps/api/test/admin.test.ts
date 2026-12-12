import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../src/modules/auth/seed.js';
import {
  GOOD_PASSWORD,
  baseUrl,
  buildTestApp,
  cookieHeader,
  createTestDb,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('initial admin and /admin guard', () => {
  let t: TestDb;
  let app: FastifyInstance;
  const adminCredentials = { adminUsername: 'Admin', adminPassword: 'admin-password-123' };

  const post = (url: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: `/api/v1${url}`, payload });
  const get = (url: string, cookie?: string) =>
    app.inject({ method: 'GET', url: `/api/v1${url}`, headers: cookie ? { cookie } : {} });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('seeds the admin on an empty database, idempotently, and it can log in (AC-20.3.1)', async () => {
    expect(await seedAdmin(t.db, adminCredentials)).toBe(true);
    expect(await seedAdmin(t.db, adminCredentials)).toBe(false);
    const rows = (await t.pool.query('SELECT username, role FROM users')).rows;
    expect(rows).toEqual([{ username: 'admin', role: 'admin' }]);

    const login = await post('/auth/login', {
      username: 'admin',
      password: adminCredentials.adminPassword,
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().user.role).toBe('admin');
    // A weak ADMIN_PASSWORD refuses to start instead of seeding.
    await t.truncate();
    await expect(
      seedAdmin(t.db, { adminUsername: 'admin', adminPassword: 'password' }),
    ).rejects.toThrow(/ADMIN_PASSWORD/);
  });

  it('answers 401 without a session and 403 to a regular user on /admin/* (AC-20.3.2)', async () => {
    expect((await get('/admin/ping')).statusCode).toBe(401);
    const registered = await post('/auth/register', {
      username: 'plain_user',
      password: GOOD_PASSWORD,
    });
    const cookie = cookieHeader(registered.headers['set-cookie']);
    expect((await get('/admin/ping', cookie)).statusCode).toBe(403);
    expect((await get('/admin/anything/else', cookie)).statusCode).toBe(403);
  });

  it('lets the admin through', async () => {
    await seedAdmin(t.db, adminCredentials);
    const login = await post('/auth/login', {
      username: 'admin',
      password: adminCredentials.adminPassword,
    });
    const cookie = cookieHeader(login.headers['set-cookie']);
    const response = await get('/admin/ping', cookie);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
    expect((await get('/admin/missing', cookie)).statusCode).toBe(404);
  });
});
