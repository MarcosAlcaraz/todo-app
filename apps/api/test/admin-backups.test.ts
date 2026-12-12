import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackupRunner } from '../src/modules/backups/service.js';
import {
  baseUrl,
  bearerFor,
  buildTestApp,
  createTestDb,
  createUser,
  type TestDb,
} from './helpers.js';

describe.skipIf(!baseUrl)('/admin/backups', () => {
  let t: TestDb;
  let dir: string;
  let app: FastifyInstance;
  let calls: string[];
  let headers: Record<string, string>;

  const runner: BackupRunner = {
    async backup(prefix) {
      const name = `${prefix}-20261212-010203.sql.gz.enc`;
      await writeFile(join(dir, name), 'x');
      calls.push(`backup:${prefix}`);
      return name;
    },
    async restore(file) {
      calls.push(`restore:${file}`);
    },
  };

  const call = (method: 'GET' | 'POST', url: string, payload?: unknown, h = headers) =>
    app.inject({ method, url: `/api/v1/admin${url}`, headers: h, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    dir = await mkdtemp(join(tmpdir(), 'todo-backups-'));
    app = buildTestApp(t.db, {
      config: { backups: { dir, encryptionKey: 'k' } },
      backupRunner: runner,
    });
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await t.truncate();
    calls = [];
    await rm(dir, { recursive: true, force: true });
    dir = await mkdtemp(join(tmpdir(), 'todo-backups-'));
    // The service keeps the directory it was built with: rebuild the app on the new one.
    await app.close();
    app = buildTestApp(t.db, {
      config: { backups: { dir, encryptionKey: 'k' } },
      backupRunner: runner,
    });
    await createUser(t.db, 'boss', { role: 'admin' });
    headers = await bearerFor(app, 'boss');
  });

  it('lists only backup files, newest first, and is admin-only', async () => {
    await writeFile(join(dir, 'todo-20261210-030000.sql.gz.enc'), 'aa');
    await writeFile(join(dir, 'todo-20261211-030000.sql.gz.enc'), 'aaa');
    await writeFile(join(dir, 'prerestore-20261211-120000.sql.gz.enc'), 'a');
    await writeFile(join(dir, 'notes.txt'), 'nope');
    await writeFile(join(dir, 'todo-20261211-030000.sql.gz.enc.partial'), 'nope');

    const res = await call('GET', '/backups');
    expect(res.statusCode).toBe(200);
    expect(res.json().backups).toEqual([
      {
        id: 'prerestore-20261211-120000',
        kind: 'prerestore',
        createdAt: '2026-12-11T12:00:00.000Z',
        sizeBytes: 1,
      },
      {
        id: 'todo-20261211-030000',
        kind: 'todo',
        createdAt: '2026-12-11T03:00:00.000Z',
        sizeBytes: 3,
      },
      {
        id: 'todo-20261210-030000',
        kind: 'todo',
        createdAt: '2026-12-10T03:00:00.000Z',
        sizeBytes: 2,
      },
    ]);

    await createUser(t.db, 'ana');
    expect((await call('GET', '/backups', undefined, await bearerFor(app, 'ana'))).statusCode).toBe(
      403,
    );
  });

  it('takes a backup on demand', async () => {
    const res = await call('POST', '/backups');
    expect(res.statusCode).toBe(201);
    expect(res.json().backup.id).toBe('todo-20261212-010203');
    expect(calls).toEqual(['backup:todo']);
  });

  it('restores only with the typed id, after a safety copy, and rejects unknown ids', async () => {
    await writeFile(join(dir, 'todo-20261211-030000.sql.gz.enc'), 'aaa');

    const wrong = await call('POST', '/backups/todo-20261211-030000/restore', { confirm: 'yes' });
    expect(wrong.statusCode).toBe(422);
    const traversal = await call('POST', '/backups/..%2F..%2Fetc%2Fpasswd/restore', {
      confirm: '../../etc/passwd',
    });
    expect(traversal.statusCode).toBe(404);
    const missing = await call('POST', '/backups/todo-20200101-000000/restore', {
      confirm: 'todo-20200101-000000',
    });
    expect(missing.statusCode).toBe(404);
    expect(calls).toEqual([]);

    const ok = await call('POST', '/backups/todo-20261211-030000/restore', {
      confirm: 'todo-20261211-030000',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({
      restored: 'todo-20261211-030000',
      safetyCopy: 'prerestore-20261212-010203',
    });
    expect(calls).toEqual([
      'backup:prerestore',
      `restore:${join(dir, 'todo-20261211-030000.sql.gz.enc')}`,
    ]);
  });

  it('answers 503 when backups are not configured', async () => {
    const plain = buildTestApp(t.db);
    const h = await bearerFor(plain, 'boss');
    const res = await plain.inject({ method: 'GET', url: '/api/v1/admin/backups', headers: h });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toBe('backups_disabled');
    await plain.close();
  });
});
