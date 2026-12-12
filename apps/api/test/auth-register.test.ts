import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GOOD_PASSWORD, baseUrl, buildTestApp, createTestDb, type TestDb } from './helpers.js';

describe.skipIf(!baseUrl)('POST /api/v1/auth/register', () => {
  let t: TestDb;
  let app: FastifyInstance;
  const verdict = { valid: true };

  const register = (payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/api/v1/auth/register', payload });
  const userCount = async () =>
    Number((await t.pool.query('SELECT count(*) FROM users')).rows[0].count);

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db, {
      config: { turnstileSecretKey: 'secret' },
      verifyTurnstile: async (token) => verdict.valid && token === 'ok-token',
    });
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('creates a user with role user, argon2id hash and a signed-in cookie (AC-20.1.5)', async () => {
    const response = await register({
      username: 'Maria.Perez',
      password: GOOD_PASSWORD,
      turnstileToken: 'ok-token',
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().user).toMatchObject({ username: 'maria.perez', role: 'user' });

    const row = (await t.pool.query('SELECT password_hash, role FROM users')).rows[0];
    expect(row.role).toBe('user');
    expect(row.password_hash.startsWith('$argon2id$')).toBe(true);
    expect(row.password_hash).not.toContain(GOOD_PASSWORD);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: response.headers['set-cookie'] as string },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.username).toBe('maria.perez');
  });

  it('answers 409 for an existing username and creates nothing (AC-20.1.2)', async () => {
    const body = { username: 'dup_user', password: GOOD_PASSWORD, turnstileToken: 'ok-token' };
    expect((await register(body)).statusCode).toBe(201);
    expect((await register({ ...body, username: 'DUP_user' })).statusCode).toBe(409);
    expect(await userCount()).toBe(1);
  });

  it('answers 422 for a password outside the policy (AC-20.1.3)', async () => {
    for (const password of ['corta', '1234567890', 'x'.repeat(129)]) {
      const response = await register({
        username: 'pw_user',
        password,
        turnstileToken: 'ok-token',
      });
      expect(response.statusCode).toBe(422);
    }
    expect(await userCount()).toBe(0);
  });

  it('answers 400 without a valid Turnstile token, before any other check (AC-20.1.4)', async () => {
    const valid = { username: 'ts_user', password: GOOD_PASSWORD };
    expect((await register(valid)).statusCode).toBe(400);
    expect((await register({ ...valid, turnstileToken: 'forged' })).statusCode).toBe(400);
    expect(
      (await register({ username: 'x', password: 'y', turnstileToken: 'forged' })).statusCode,
    ).toBe(400);
    expect(await userCount()).toBe(0);
  });
});
