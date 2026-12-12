import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_PUSH_SUBSCRIPTIONS_PER_USER } from '@todo/shared';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };

const sub = (id: string | number, keys = { p256dh: 'BKey_1-abc', auth: 'auth_1-xyz' }) => ({
  endpoint: `https://push.example.test/send/${id}`,
  keys,
});

describe.skipIf(!baseUrl)('push subscriptions API', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let appNoVapid: FastifyInstance;

  const call = (
    a: FastifyInstance,
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => a.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });
  const post = (auth: Auth | undefined, payload: unknown) =>
    call(app, 'POST', '/push/subscriptions', auth, payload);
  const rows = async (endpoint?: string) =>
    (
      await t.pool.query(
        'SELECT user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE ($1::text IS NULL OR endpoint = $1)',
        [endpoint ?? null],
      )
    ).rows;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db, {
      config: {
        vapid: { publicKey: 'public-key-value', privateKey: 'p', subject: 'mailto:a@b.test' },
      },
    });
    appNoVapid = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await appNoVapid?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('saves a valid subscription for the user (AC-60.3.2)', async () => {
    const a = await signUp(app, 'ana');
    const res = await post(a, sub(1));
    expect(res.statusCode).toBe(201);
    expect(res.json().subscription).toMatchObject({ endpoint: sub(1).endpoint });
    const stored = await rows();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ endpoint: sub(1).endpoint, p256dh: 'BKey_1-abc' });
  });

  it('repeating an endpoint does not duplicate and updates the keys (200)', async () => {
    const a = await signUp(app, 'ana');
    await post(a, sub(1));
    const again = await post(a, sub(1, { p256dh: 'New_p256dh', auth: 'New_auth' }));
    expect(again.statusCode).toBe(200);
    const stored = await rows();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ p256dh: 'New_p256dh', auth: 'New_auth' });
  });

  it('reassigns an endpoint of another user to the current user', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    await post(a, sub(1));
    expect((await post(b, sub(1))).statusCode).toBe(200);
    const stored = await rows(sub(1).endpoint);
    expect(stored).toHaveLength(1);
    const beto = await t.pool.query("SELECT id FROM users WHERE username = 'beto'");
    expect(stored[0].user_id).toBe(beto.rows[0].id);
  });

  it('rejects the 11th subscription of a user with 422 quota_exceeded', async () => {
    const a = await signUp(app, 'ana');
    for (let i = 0; i < MAX_PUSH_SUBSCRIPTIONS_PER_USER; i++) {
      expect((await post(a, sub(i))).statusCode).toBe(201);
    }
    const over = await post(a, sub('extra'));
    expect(over.statusCode).toBe(422);
    expect(over.json().error).toBe('quota_exceeded');
    expect((await post(a, sub(0))).statusCode).toBe(200);
  });

  it('rejects http endpoints and empty keys with 422', async () => {
    const a = await signUp(app, 'ana');
    const http = await post(a, { ...sub(1), endpoint: 'http://push.example.test/x' });
    expect(http.statusCode).toBe(422);
    const noKeys = await post(a, sub(1, { p256dh: '', auth: 'abc' }));
    expect(noKeys.statusCode).toBe(422);
    expect(await rows()).toHaveLength(0);
  });

  it('deletes only the caller subscription (204 either way)', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    await post(a, sub(1));
    expect(
      (await call(app, 'DELETE', '/push/subscriptions', b, { endpoint: sub(1).endpoint }))
        .statusCode,
    ).toBe(204);
    expect(await rows()).toHaveLength(1);
    expect(
      (await call(app, 'DELETE', '/push/subscriptions', a, { endpoint: sub(1).endpoint }))
        .statusCode,
    ).toBe(204);
    expect(await rows()).toHaveLength(0);
  });

  it('answers 401 without a session', async () => {
    expect((await post(undefined, sub(1))).statusCode).toBe(401);
    expect((await call(app, 'GET', '/push/vapid-public-key')).statusCode).toBe(401);
  });

  it('serves the VAPID public key, or 503 push_disabled without configuration', async () => {
    const a = await signUp(app, 'ana');
    const ok = await call(app, 'GET', '/push/vapid-public-key', a);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ publicKey: 'public-key-value' });
    const off = await call(appNoVapid, 'GET', '/push/vapid-public-key', a);
    expect(off.statusCode).toBe(503);
    expect(off.json().error).toBe('push_disabled');
  });
});
