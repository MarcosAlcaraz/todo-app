import { API_PREFIX, type RefreshRequest, type TokenPairResponse } from '@todo/shared';
import type { TokenStore } from './token-store';

/** HTTP status + the API's machine-readable `error` code (same contract as the web client). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Code thrown when the session cannot be renewed: the app must go back to login. */
export const SESSION_EXPIRED = 'session_expired';

/** Code thrown when no server has been chosen yet. */
export const NO_SERVER = 'no_server';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiClientOptions {
  /** Server chosen by the user (e.g. https://tareas.example.com); null until there is one. */
  baseUrl: () => string | null;
  store: TokenStore;
  fetch?: typeof fetch;
  /** Called once the tokens are gone because the refresh was rejected. */
  onSessionExpired?: () => void;
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient({
  baseUrl,
  store,
  fetch: fetchImpl = (...args) => fetch(...args),
  onSessionExpired,
}: ApiClientOptions) {
  const root = () => {
    const base = baseUrl();
    if (!base) throw new ApiError(0, NO_SERVER);
    return `${base.replace(/\/+$/, '')}${API_PREFIX}`;
  };
  let refreshing: Promise<'ok' | 'rejected'> | null = null;

  function send(method: Method, path: string, body?: unknown, token?: string) {
    const headers: Record<string, string> = { Accept: 'application/json' };
    // Content-Type only with a body: Fastify rejects an empty JSON body.
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetchImpl(`${root()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function errorOf(res: Response) {
    let code = 'unknown';
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === 'string') code = body.error;
    } catch {
      // Non-JSON error body: keep the generic code.
    }
    return new ApiError(res.status, code);
  }

  async function parse<T>(res: Response): Promise<T> {
    if (!res.ok) throw await errorOf(res);
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }

  /**
   * One refresh at a time: rotating the same refresh token twice revokes the whole session
   * (ADR-003), so concurrent 401s share this promise. A network error propagates without
   * touching the tokens (offline is not a logout).
   */
  function refresh() {
    refreshing ??= (async () => {
      try {
        const tokens = await store.load();
        if (!tokens) return 'rejected' as const;
        const body: RefreshRequest = { refreshToken: tokens.refreshToken };
        const res = await send('POST', '/auth/refresh', body);
        if (!res.ok) return 'rejected' as const;
        const pair = (await res.json()) as TokenPairResponse;
        await store.save({ accessToken: pair.accessToken, refreshToken: pair.refreshToken });
        return 'ok' as const;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function expire(): Promise<never> {
    await store.clear();
    onSessionExpired?.();
    throw new ApiError(401, SESSION_EXPIRED);
  }

  /** Authenticated call: Bearer token, one renewal on `401 unauthorized`, then one retry. */
  async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const tokens = await store.load();
    if (!tokens) return expire();
    const res = await send(method, path, body, tokens.accessToken);
    if (res.status !== 401) return parse<T>(res);

    // Only an unknown/expired token is renewed; `invalid_credentials` is a wrong password.
    const error = await errorOf(res);
    if (error.code !== 'unauthorized') throw error;

    const current = await store.load();
    if (!current) return expire();
    // Another call already renewed while this one was in flight: just use the new token.
    if (current.accessToken === tokens.accessToken && (await refresh()) === 'rejected') {
      return expire();
    }
    const renewed = await store.load();
    if (!renewed) return expire();
    const retry = await send(method, path, body, renewed.accessToken);
    if (retry.status === 401) {
      const again = await errorOf(retry);
      if (again.code === 'unauthorized') return expire();
      throw again;
    }
    return parse<T>(retry);
  }

  /** Call without a session (login). */
  async function requestPublic<T>(method: Method, path: string, body?: unknown): Promise<T> {
    return parse<T>(await send(method, path, body));
  }

  /** Best effort: revokes the session on the server; never renews. */
  async function revoke(accessToken: string) {
    await send('POST', '/auth/logout', undefined, accessToken);
  }

  return { request, requestPublic, revoke };
}
