import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GOOD_PASSWORD, baseUrl, buildTestApp, createTestDb, type TestDb } from './helpers.js';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

describe.skipIf(!baseUrl)('mobile tokens: /auth/token and /auth/refresh', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const post = (url: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: `/api/v1${url}`, payload });
  const me = (accessToken: string) =>
    app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
  const issue = async (): Promise<Tokens> =>
    (await post('/auth/token', { username: 'movil_user', password: GOOD_PASSWORD })).json();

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
    await post('/auth/register', { username: 'movil_user', password: GOOD_PASSWORD });
  });

  it('issues an access and a refresh token; the access token authorizes /me (AC-20.2.2)', async () => {
    const response = await post('/auth/token', { username: 'movil_user', password: GOOD_PASSWORD });
    expect(response.statusCode).toBe(200);
    const tokens: Tokens = response.json();
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();
    const profile = await me(tokens.accessToken);
    expect(profile.statusCode).toBe(200);
    expect(profile.json().user.username).toBe('movil_user');
    expect(
      (await post('/auth/token', { username: 'movil_user', password: 'nope-nope-nope' }))
        .statusCode,
    ).toBe(401);
    // Refresh tokens are not access tokens, and neither is garbage.
    expect((await me(tokens.refreshToken)).statusCode).toBe(401);
  });

  it('rotates on refresh: new pair works, the old access and refresh stop (AC-20.2.3)', async () => {
    const first = await issue();
    const response = await post('/auth/refresh', { refreshToken: first.refreshToken });
    expect(response.statusCode).toBe(200);
    const second: Tokens = response.json();
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect((await me(second.accessToken)).statusCode).toBe(200);
    expect((await me(first.accessToken)).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: first.refreshToken })).statusCode).toBe(
      401,
    );
  });

  it('revokes the whole session when a used refresh token is replayed', async () => {
    const first = await issue();
    const second: Tokens = (
      await post('/auth/refresh', { refreshToken: first.refreshToken })
    ).json();
    expect((await post('/auth/refresh', { refreshToken: first.refreshToken })).statusCode).toBe(
      401,
    );
    // The legitimate newest pair is dead too: the family was revoked.
    expect((await me(second.accessToken)).statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: second.refreshToken })).statusCode).toBe(
      401,
    );
    expect((await t.pool.query("SELECT 1 FROM sessions WHERE kind = 'mobile'")).rowCount).toBe(0);
  });
});
