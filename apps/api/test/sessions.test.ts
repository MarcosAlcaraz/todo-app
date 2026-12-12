import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { labelFromUserAgent } from '../src/lib/device.js';
import {
  baseUrl,
  buildTestApp,
  cookieHeader,
  createTestDb,
  GOOD_PASSWORD,
  signUp,
  TEST_ORIGIN,
  type TestDb,
} from './helpers.js';

type Session = { id: string; kind: string; device: string | null; current: boolean };
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';

describe('device labels', () => {
  it('names the browser and system', () => {
    expect(labelFromUserAgent(FIREFOX)).toBe('Firefox · Linux');
    expect(
      labelFromUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0',
      ),
    ).toBe('Edge · Windows');
    expect(
      labelFromUserAgent(
        'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome · Android');
    expect(labelFromUserAgent('okhttp/4.12.0')).toBeNull();
    expect(labelFromUserAgent(undefined)).toBeNull();
  });
});

describe.skipIf(!baseUrl)('account sessions', () => {
  let t: TestDb;
  let app: FastifyInstance;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  const list = async (headers: Record<string, string>) =>
    (await app.inject({ method: 'GET', url: '/api/v1/me/sessions', headers })).json()
      .sessions as Session[];

  async function loginWeb(username: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'user-agent': FIREFOX },
      payload: { username, password: GOOD_PASSWORD },
    });
    return { cookie: cookieHeader(res.headers['set-cookie']), origin: TEST_ORIGIN };
  }

  async function loginPhone(username: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/token',
      payload: { username, password: GOOD_PASSWORD, device: 'Pixel 8 · Android 15\u0007' },
    });
    return {
      authorization: `Bearer ${res.json().accessToken as string}`,
      refreshToken: res.json().refreshToken as string,
    };
  }

  it('lists the devices, marks the current one and ends others', async () => {
    const first = await signUp(app, 'ana');
    const laptop = await loginWeb('ana');
    const phone = await loginPhone('ana');
    await signUp(app, 'beto');

    const seen = await list(laptop);
    expect(seen).toHaveLength(3);
    expect(seen.find((s) => s.current)).toMatchObject({ kind: 'web', device: 'Firefox · Linux' });
    const mobile = seen.find((s) => s.kind === 'mobile')!;
    expect(mobile.device).toBe('Pixel 8 · Android 15');

    // Ending the phone's session signs it out, refresh included.
    const ended = await app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${mobile.id}`,
      headers: laptop,
    });
    expect(ended.statusCode).toBe(204);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/me',
          headers: { authorization: phone.authorization },
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/refresh',
          payload: { refreshToken: phone.refreshToken },
        })
      ).statusCode,
    ).toBe(401);

    // The current one is ended with logout instead.
    const current = seen.find((s) => s.current)!;
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/api/v1/me/sessions/${current.id}`,
          headers: laptop,
        })
      ).statusCode,
    ).toBe(422);

    // «Sign out everywhere else».
    const revoked = await app.inject({
      method: 'POST',
      url: '/api/v1/me/sessions/revoke-others',
      headers: laptop,
    });
    expect(revoked.json()).toEqual({ revoked: 1 });
    expect(
      (await app.inject({ method: 'GET', url: '/api/v1/me', headers: first })).statusCode,
    ).toBe(401);
    expect(await list(laptop)).toHaveLength(1);
  });

  it('never touches another account', async () => {
    const ana = await signUp(app, 'ana');
    const beto = await signUp(app, 'beto');
    const [betoSession] = await list(beto);
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${betoSession!.id}`,
      headers: ana,
    });
    expect(res.statusCode).toBe(404);
    expect(
      (await app.inject({ method: 'DELETE', url: '/api/v1/me/sessions/nope', headers: ana }))
        .statusCode,
    ).toBe(404);
    expect(await list(beto)).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/sessions' })).statusCode).toBe(401);
  });
});
