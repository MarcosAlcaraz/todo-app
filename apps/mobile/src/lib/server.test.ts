import { describe, expect, it } from 'vitest';
import {
  checkServer,
  displayServer,
  isInsecure,
  normalizeServerUrl,
  resolveServer,
} from './server';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('normalizeServerUrl', () => {
  it('adds https:// and drops a trailing slash or a pasted /api/v1', () => {
    expect(normalizeServerUrl(' tareas.example.com ')).toBe('https://tareas.example.com');
    expect(normalizeServerUrl('https://tareas.example.com/')).toBe('https://tareas.example.com');
    expect(normalizeServerUrl('https://tareas.example.com/api/v1/')).toBe(
      'https://tareas.example.com',
    );
    expect(normalizeServerUrl('HTTPS://Tareas.Example.com')).toBe('https://tareas.example.com');
  });

  it('keeps an explicit http://, a port and a sub-path', () => {
    expect(normalizeServerUrl('http://192.168.1.20:8080')).toBe('http://192.168.1.20:8080');
    expect(normalizeServerUrl('https://example.com/tareas/')).toBe('https://example.com/tareas');
  });

  it('rejects other schemes, credentials and garbage', () => {
    expect(normalizeServerUrl('ftp://example.com')).toBeNull();
    expect(normalizeServerUrl('https://user:pass@example.com')).toBeNull();
    expect(normalizeServerUrl('https://')).toBeNull();
    expect(normalizeServerUrl('   ')).toBeNull();
  });

  it('flags plain HTTP and shows the host without the scheme', () => {
    expect(isInsecure('http://192.168.1.20')).toBe(true);
    expect(isInsecure('https://tareas.example.com')).toBe(false);
    expect(displayServer('https://example.com/tareas')).toBe('example.com/tareas');
  });
});

describe('checkServer', () => {
  it('accepts a server whose /api/v1/health answers {"status":"ok"}', async () => {
    const seen: string[] = [];
    const result = await checkServer('https://tareas.example.com', async (input) => {
      seen.push(String(input));
      return json(200, { status: 'ok' });
    });
    expect(result).toEqual({ ok: true });
    expect(seen).toEqual(['https://tareas.example.com/api/v1/health']);
  });

  it('reports an unreachable server (network error or timeout)', async () => {
    const offline = await checkServer('https://x.test', async () => {
      throw new TypeError('Network request failed');
    });
    expect(offline).toEqual({ ok: false, problem: 'unreachable' });

    const slow = await checkServer(
      'https://x.test',
      (_input, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
      20,
    );
    expect(slow).toEqual({ ok: false, problem: 'unreachable' });
  });

  it('reports a server that is not todo-app (wrong JSON, error status or HTML)', async () => {
    for (const res of [
      json(200, { status: 'up' }),
      json(503, { status: 'ok' }),
      new Response('<html></html>', { status: 200 }),
    ]) {
      await expect(checkServer('https://x.test', async () => res)).resolves.toEqual({
        ok: false,
        problem: 'notTodo',
      });
    }
  });
});

describe('resolveServer', () => {
  it('validates input before contacting the server', async () => {
    const never = async () => {
      throw new Error('must not be called');
    };
    await expect(resolveServer('  ', never)).resolves.toEqual({ ok: false, problem: 'empty' });
    await expect(resolveServer('ftp://x', never)).resolves.toEqual({
      ok: false,
      problem: 'invalidUrl',
    });
    await expect(
      resolveServer('tareas.example.com/', async () => json(200, { status: 'ok' })),
    ).resolves.toEqual({ ok: true, url: 'https://tareas.example.com' });
  });
});
