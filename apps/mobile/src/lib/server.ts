import { API_PREFIX } from '@todo/shared';

export type ServerProblem = 'empty' | 'invalidUrl' | 'unreachable' | 'notTodo';

/**
 * Turns what the user typed into the server origin (plus an optional sub-path):
 * `tareas.example.com` → `https://tareas.example.com`; a trailing `/` or a pasted `/api/v1`
 * is dropped. Only http and https. Returns null when it is not a usable URL.
 */
export function normalizeServerUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname) return null;
  if (url.username || url.password) return null;
  let path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith(API_PREFIX)) path = path.slice(0, -API_PREFIX.length).replace(/\/+$/, '');
  return `${url.protocol}//${url.host}${path}`;
}

/** Plain HTTP sends the password and the tokens unencrypted: the UI warns about it. */
export const isInsecure = (serverUrl: string) => serverUrl.startsWith('http://');

/** Host (and sub-path) to show the user, without the scheme. */
export const displayServer = (serverUrl: string) => serverUrl.replace(/^https?:\/\//, '');

/**
 * Checks that a todo-app API answers there: `GET /api/v1/health` must return
 * `{"status":"ok"}` within the timeout.
 */
export async function checkServer(
  serverUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs = 8000,
): Promise<{ ok: true } | { ok: false; problem: ServerProblem }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(`${serverUrl}${API_PREFIX}/health`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch {
    return { ok: false, problem: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
  try {
    const body = (await res.json()) as { status?: unknown };
    return res.ok && body.status === 'ok' ? { ok: true } : { ok: false, problem: 'notTodo' };
  } catch {
    return { ok: false, problem: 'notTodo' };
  }
}

/** Validates what the user typed: normalized URL, or the reason it cannot be used. */
export async function resolveServer(
  input: string,
  fetchImpl?: typeof fetch,
  timeoutMs?: number,
): Promise<{ ok: true; url: string } | { ok: false; problem: ServerProblem }> {
  if (!input.trim()) return { ok: false, problem: 'empty' };
  const url = normalizeServerUrl(input);
  if (!url) return { ok: false, problem: 'invalidUrl' };
  const check = await checkServer(url, fetchImpl, timeoutMs);
  return check.ok ? { ok: true, url } : check;
}
