import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  baseUrl,
  bearerFor,
  buildTestApp,
  createTestDb,
  createUser,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('delete users and manage the admin role', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let adminId: string;
  let headers: Record<string, string>;

  const remove = (id: string, payload: Record<string, unknown> | undefined) =>
    app.inject({ method: 'DELETE', url: `/api/v1/admin/users/${id}`, headers, payload });
  const setRole = (id: string, role: unknown) =>
    app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${id}/role`,
      headers,
      payload: { role },
    });
  const count = async (table: string, where = 'true') =>
    Number((await t.pool.query(`SELECT count(*) c FROM ${table} WHERE ${where}`)).rows[0].c);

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

  it('deletes the account and every row that belongs to it (AC-50.2.4)', async () => {
    const user = await createUser(t.db, 'carol');
    await bearerFor(app, 'carol');
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'carol', password: 'bad-password-123' },
    });
    expect(await count('login_throttle', `username = 'carol'`)).toBe(1);

    const res = await remove(user.id, { confirmUsername: 'Carol' });
    expect(res.statusCode).toBe(204);
    expect(await count('users', `username = 'carol'`)).toBe(0);
    expect(await count('sessions', `user_id = '${user.id}'`)).toBe(0);
    expect(await count('refresh_tokens', `session_id NOT IN (SELECT id FROM sessions)`)).toBe(0);
    expect(await count('login_throttle', `username = 'carol'`)).toBe(0);
    expect(await count('users')).toBe(1);
  });

  it('refuses a wrong or missing confirmation (422) without deleting', async () => {
    const user = await createUser(t.db, 'carol');
    const wrong = await remove(user.id, { confirmUsername: 'other' });
    expect(wrong.statusCode).toBe(422);
    expect(wrong.json().error).toBe('confirmation_mismatch');
    expect((await remove(user.id, {})).statusCode).toBe(422);
    expect(await count('users', `username = 'carol'`)).toBe(1);
  });

  it('answers 409 on oneself and 404 for an unknown user', async () => {
    const self = await remove(adminId, { confirmUsername: 'boss' });
    expect(self.statusCode).toBe(409);
    expect(self.json().error).toBe('cannot_target_self');
    expect(
      (await remove('00000000-0000-4000-8000-000000000000', { confirmUsername: 'x' })).statusCode,
    ).toBe(404);
    expect(await count('users', `username = 'boss'`)).toBe(1);
  });

  it('grants and removes the admin role', async () => {
    const user = await createUser(t.db, 'carol');
    const up = await setRole(user.id, 'admin');
    expect(up.statusCode).toBe(200);
    expect(up.json().user.role).toBe('admin');
    const down = await setRole(user.id, 'user');
    expect(down.json().user.role).toBe('user');
    expect((await setRole(user.id, 'root')).statusCode).toBe(422);
    expect((await setRole('00000000-0000-4000-8000-000000000000', 'admin')).statusCode).toBe(404);
  });

  it('answers 409 when changing the own role', async () => {
    const res = await setRole(adminId, 'user');
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('cannot_target_self');
  });
});
