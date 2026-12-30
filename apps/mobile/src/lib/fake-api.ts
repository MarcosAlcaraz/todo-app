// Test double of the API's auth contract (ADR-003): rotating refresh tokens where reusing a
// spent one revokes the session. Only imported by *.test.ts files.
import type { AuthUser } from '@todo/shared';

interface Call {
  method: string;
  path: string;
  auth?: string;
  body?: unknown;
}

export function createFakeApi(user: AuthUser) {
  let seq = 0;
  const live = new Set<string>();
  const refreshes = new Map<string, 'fresh' | 'used'>();
  const calls: Call[] = [];
  let revoked = false;
  let password = 'correct-horse-battery';
  const state = { offline: false, failMe: false };

  const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  function issue() {
    seq += 1;
    const pair = { accessToken: `a${seq}`, refreshToken: `r${seq}` };
    live.clear();
    live.add(pair.accessToken);
    refreshes.set(pair.refreshToken, 'fresh');
    return { ...pair, tokenType: 'Bearer' as const, expiresIn: 900 };
  }

  /** Simulates the 15-minute expiry of the current access token. */
  const expireAccess = () => live.clear();

  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    if (state.offline) throw new TypeError('Network request failed');
    const url = new URL(String(input));
    const path = url.pathname.replace('/api/v1', '');
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const auth = headers.Authorization?.replace(/^Bearer /, '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const method = init?.method ?? 'GET';
    calls.push({ method, path, auth, body });
    const authed = auth !== undefined && live.has(auth) && !revoked;

    if (path === '/auth/token') {
      if (body?.password !== password) return json(401, { error: 'invalid_credentials' });
      revoked = false;
      return json(200, issue());
    }
    if (path === '/auth/refresh') {
      const state = refreshes.get(body?.refreshToken);
      if (state !== 'fresh' || revoked) {
        if (state === 'used') revoked = true;
        return json(401, { error: 'invalid_refresh_token' });
      }
      refreshes.set(body.refreshToken, 'used');
      return json(200, issue());
    }
    if (path === '/auth/logout') {
      revoked = true;
      return json(204);
    }
    if (!authed) return json(401, { error: 'unauthorized' });
    if (path === '/me') {
      return state.failMe ? json(500, { error: 'internal' }) : json(200, { user });
    }
    if (path === '/auth/change-password') {
      if (body?.currentPassword !== password) return json(401, { error: 'invalid_credentials' });
      password = body.newPassword;
      user = { ...user, mustChangePassword: false };
      return json(204);
    }
    if (path === '/auth/change-username') {
      if (body?.currentPassword !== password) return json(401, { error: 'invalid_credentials' });
      user = { ...user, username: body.username };
      return json(200, { user });
    }
    if (path === '/lists') return json(200, { lists: [] });
    return json(404, { error: 'not_found' });
  };

  return {
    fetch: fetch as typeof globalThis.fetch,
    calls,
    state,
    expireAccess,
    revoke: () => {
      revoked = true;
    },
    password: () => password,
  };
}
