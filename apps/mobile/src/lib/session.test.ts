import { describe, expect, it } from 'vitest';
import { createApiClient } from './api';
import { createFakeApi } from './fake-api';
import { createSession } from './session';
import { createMemoryTokenStore, parseTokens } from './token-store';

const user = {
  id: 'u1',
  username: 'ana',
  role: 'user' as const,
  mustChangePassword: false,
  welcomeDismissed: true,
};

function setup(account = user) {
  const server = createFakeApi(account);
  const store = createMemoryTokenStore();
  const api = createApiClient({ baseUrl: () => 'https://todo.test', store, fetch: server.fetch });
  return { server, store, session: createSession({ api, store }) };
}

describe('mobile session', () => {
  it('logs in with /auth/token, keeps the pair and returns the user from /me', async () => {
    const { server, store, session } = setup();
    await expect(session.login('ana', server.password())).resolves.toEqual(user);
    expect(await store.load()).toEqual({ accessToken: 'a1', refreshToken: 'r1' });
  });

  it('saves nothing when the credentials are wrong', async () => {
    const { store, session } = setup();
    await expect(session.login('ana', 'wrong-password')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    expect(await store.load()).toBeNull();
  });

  it('saves nothing when /me fails after the token was issued', async () => {
    const { server, store, session } = setup();
    server.state.failMe = true;
    await expect(session.login('ana', server.password())).rejects.toMatchObject({ status: 500 });
    expect(await store.load()).toBeNull();
  });

  it('restores a saved session, renewing it if needed, and returns null without one', async () => {
    const { server, session } = setup();
    await expect(session.restore()).resolves.toBeNull();
    await session.login('ana', server.password());
    server.expireAccess();
    await expect(session.restore()).resolves.toEqual(user);
  });

  it('restore returns null when the session was revoked elsewhere', async () => {
    const { server, store, session } = setup();
    await session.login('ana', server.password());
    server.revoke();
    await expect(session.restore()).resolves.toBeNull();
    expect(await store.load()).toBeNull();
  });

  it('logout revokes on the server and always clears locally, even offline', async () => {
    const online = setup();
    await online.session.login('ana', online.server.password());
    await online.session.logout();
    expect(online.server.calls.at(-1)).toMatchObject({ path: '/auth/logout', auth: 'a1' });
    expect(await online.store.load()).toBeNull();

    const offline = setup();
    await offline.session.login('ana', offline.server.password());
    offline.server.state.offline = true;
    await expect(offline.session.logout()).resolves.toBeUndefined();
    expect(await offline.store.load()).toBeNull();
  });

  it('changes a temporary password and returns the user without mustChangePassword', async () => {
    const { server, session } = setup({ ...user, mustChangePassword: true });
    const first = await session.login('ana', server.password());
    expect(first.mustChangePassword).toBe(true);
    const updated = await session.changePassword(server.password(), 'a-brand-new-passphrase');
    expect(updated.mustChangePassword).toBe(false);
    expect(server.password()).toBe('a-brand-new-passphrase');
  });

  it('changes the username with the password and keeps the session', async () => {
    const { server, session } = setup();
    await session.login('ana', server.password());
    await expect(session.changeUsername('ana.nueva', 'nope')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    const updated = await session.changeUsername('ana.nueva', server.password());
    expect(updated.username).toBe('ana.nueva');
    expect((await session.restore())?.username).toBe('ana.nueva');
  });
});

describe('parseTokens', () => {
  it('accepts a stored pair and rejects anything malformed', () => {
    expect(parseTokens('{"accessToken":"a","refreshToken":"r"}')).toEqual({
      accessToken: 'a',
      refreshToken: 'r',
    });
    expect(parseTokens(null)).toBeNull();
    expect(parseTokens('not json')).toBeNull();
    expect(parseTokens('{"accessToken":"a"}')).toBeNull();
  });
});
