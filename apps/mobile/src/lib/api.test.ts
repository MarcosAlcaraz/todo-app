import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, NO_SERVER, SESSION_EXPIRED } from './api';
import { createFakeApi } from './fake-api';
import { createMemoryTokenStore } from './token-store';

const user = {
  id: 'u1',
  username: 'ana',
  role: 'user' as const,
  mustChangePassword: false,
  welcomeDismissed: true,
};

async function signedIn() {
  const server = createFakeApi(user);
  const store = createMemoryTokenStore();
  const onSessionExpired = vi.fn();
  const api = createApiClient({
    baseUrl: () => 'https://todo.test/',
    store,
    fetch: server.fetch,
    onSessionExpired,
  });
  const pair = await api.requestPublic<{ accessToken: string; refreshToken: string }>(
    'POST',
    '/auth/token',
    { username: 'ana', password: server.password() },
  );
  await store.save(pair);
  return { server, store, api, onSessionExpired };
}

describe('mobile API client', () => {
  it('sends the access token as Bearer under /api/v1', async () => {
    const { server, api } = await signedIn();
    await api.request('GET', '/me');
    expect(server.calls.at(-1)).toMatchObject({ method: 'GET', path: '/me', auth: 'a1' });
  });

  it('renews once on 401 unauthorized and retries with the new token', async () => {
    const { server, store, api } = await signedIn();
    server.expireAccess();
    await expect(api.request('GET', '/me')).resolves.toEqual({ user });
    expect(await store.load()).toEqual({ accessToken: 'a2', refreshToken: 'r2' });
    expect(server.calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
  });

  it('shares one renewal between concurrent calls (reusing a refresh would revoke the session)', async () => {
    const { server, store, api, onSessionExpired } = await signedIn();
    server.expireAccess();
    await Promise.all([
      api.request('GET', '/me'),
      api.request('GET', '/lists'),
      api.request('GET', '/me'),
    ]);
    expect(server.calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
    expect(await store.load()).not.toBeNull();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('clears the tokens and reports the expiry when the refresh is rejected', async () => {
    const { server, store, api, onSessionExpired } = await signedIn();
    server.revoke();
    await expect(api.request('GET', '/me')).rejects.toMatchObject({
      status: 401,
      code: SESSION_EXPIRED,
    });
    expect(await store.load()).toBeNull();
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it('does not renew on invalid_credentials (wrong password)', async () => {
    const { server, api } = await signedIn();
    await expect(
      api.request('POST', '/auth/change-password', { currentPassword: 'nope', newPassword: 'x' }),
    ).rejects.toMatchObject({ status: 401, code: 'invalid_credentials' });
    expect(server.calls.some((c) => c.path === '/auth/refresh')).toBe(false);
  });

  it('keeps the tokens when the network fails during a renewal (offline is not a logout)', async () => {
    const { server, store, api, onSessionExpired } = await signedIn();
    server.expireAccess();
    const before = await store.load();
    const original = server.fetch;
    let first = true;
    const flaky = createApiClient({
      baseUrl: () => 'https://todo.test',
      store,
      onSessionExpired,
      fetch: async (input, init) => {
        if (String(input).endsWith('/auth/refresh') && first) {
          first = false;
          throw new TypeError('Network request failed');
        }
        return original(input, init);
      },
    });
    await expect(flaky.request('GET', '/me')).rejects.toThrow(TypeError);
    expect(await store.load()).toEqual(before);
    expect(onSessionExpired).not.toHaveBeenCalled();
    void api;
  });

  it('turns API errors into ApiError with the machine-readable code', async () => {
    const { api } = await signedIn();
    const error = await api.request('GET', '/nowhere').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'not_found' });
  });
});

describe('mobile API client without a server', () => {
  it('fails with no_server instead of calling a default host', async () => {
    const calls: string[] = [];
    const api = createApiClient({
      baseUrl: () => null,
      store: createMemoryTokenStore({ accessToken: 'a', refreshToken: 'r' }),
      fetch: async (input) => {
        calls.push(String(input));
        return new Response(null, { status: 204 });
      },
    });
    await expect(api.request('GET', '/me')).rejects.toMatchObject({ code: NO_SERVER });
    expect(calls).toEqual([]);
  });
});
