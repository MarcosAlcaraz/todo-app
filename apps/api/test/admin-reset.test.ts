import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkPasswordPolicy } from '../src/modules/auth/password.js';
import {
  baseUrl,
  bearerFor,
  buildTestApp,
  createTestDb,
  createUser,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('POST /admin/users/:id/reset-password', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let adminId: string;
  let headers: Record<string, string>;

  const reset = (id: string) =>
    app.inject({ method: 'POST', url: `/api/v1/admin/users/${id}/reset-password`, headers });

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

  it('shows a temporary password once, closes the user sessions and forces a change', async () => {
    const user = await createUser(t.db, 'carol');
    const old = await bearerFor(app, 'carol');
    expect((await app.inject({ method: 'GET', url: '/api/v1/me', headers: old })).statusCode).toBe(
      200,
    );

    const res = await reset(user.id);
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const { temporaryPassword } = res.json();
    expect(temporaryPassword).toHaveLength(16);
    expect(checkPasswordPolicy(temporaryPassword)).toBeNull();
    expect(temporaryPassword).toMatch(/[a-z]/);
    expect(temporaryPassword).toMatch(/[A-Z]/);
    expect(temporaryPassword).toMatch(/[0-9]/);
    expect((await app.inject({ method: 'GET', url: '/api/v1/me', headers: old })).statusCode).toBe(
      401,
    );

    const row = (
      await t.pool.query(
        `SELECT must_change_password m, temp_password_expires_at - now() AS left FROM users WHERE id = $1`,
        [user.id],
      )
    ).rows[0];
    expect(row.m).toBe(true);
    expect(row.left.days * 24 + row.left.hours).toBeGreaterThanOrEqual(71);

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/token',
      payload: { username: 'carol', password: temporaryPassword },
    });
    expect(login.statusCode).toBe(200);
    const fresh = { authorization: `Bearer ${login.json().accessToken}` };
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: fresh });
    expect(me.json().user.mustChangePassword).toBe(true);
    // Any other authenticated route is blocked until the password changes.
    await t.pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [user.id]);
    const blocked = await app.inject({ method: 'GET', url: '/api/v1/admin/ping', headers: fresh });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error).toBe('password_change_required');
  });

  it('answers 404 for an unknown user', async () => {
    expect((await reset('00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    expect((await reset('not-a-uuid')).statusCode).toBe(404);
  });

  it('answers 409 when the admin targets their own account', async () => {
    const res = await reset(adminId);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('cannot_target_self');
  });
});
