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

describe.skipIf(!baseUrl)('GET /admin/users', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let headers: Record<string, string>;

  const list = (query = '') =>
    app.inject({ method: 'GET', url: `/api/v1/admin/users${query}`, headers });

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
    await createUser(t.db, 'boss', { role: 'admin' });
    headers = await bearerFor(app, 'boss');
  });

  it('paginates with the total and exposes only account data', async () => {
    for (const name of ['user_a', 'user_b', 'user_c']) await createUser(t.db, name);
    const res = await list('?page=2&pageSize=2');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ page: 2, pageSize: 2, total: 4 });
    expect(body.items).toHaveLength(2);
    expect(Object.keys(body.items[0]).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'lastAccessAt',
      'role',
      'status',
      'username',
    ]);
    const first = (await list()).json();
    expect(first.pageSize).toBe(20);
    const boss = first.items.find((u: { username: string }) => u.username === 'boss');
    expect(boss.lastAccessAt).not.toBeNull();
    expect((await list('?pageSize=101')).statusCode).toBe(422);
    expect((await list('?page=0')).statusCode).toBe(422);
  });

  it('filters by a case-insensitive substring and escapes wildcards', async () => {
    for (const name of ['maria.lopez', 'mariano', 'pedro_1', 'pedrox1']) {
      await createUser(t.db, name);
    }
    const names = async (q: string) =>
      (await list(`?q=${encodeURIComponent(q)}`))
        .json()
        .items.map((u: { username: string }) => u.username)
        .sort();
    expect(await names('MARI')).toEqual(['maria.lopez', 'mariano']);
    expect(await names('_')).toEqual(['pedro_1']);
    expect(await names('%')).toEqual([]);
  });

  it('answers 403 to a regular user and 401 without a session', async () => {
    await createUser(t.db, 'plain');
    const userHeaders = await bearerFor(app, 'plain');
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/admin/users', headers: userHeaders }))
        .statusCode,
    ).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/users' })).statusCode).toBe(401);
  });
});
