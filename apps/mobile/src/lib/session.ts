import type {
  AuthUser,
  ChangeUsernameRequest,
  MeResponse,
  TokenPairResponse,
  TokenRequest,
} from '@todo/shared';
import { ApiError, SESSION_EXPIRED, type ApiClient } from './api';
import type { TokenStore } from './token-store';

export type Session = ReturnType<typeof createSession>;

/** Session lifecycle of the app, without React: login, restore, logout, change password. */
export function createSession({
  api,
  store,
  device,
}: {
  api: ApiClient;
  store: TokenStore;
  /** Label of this phone for «Signed-in devices». */
  device?: () => string | undefined;
}) {
  const me = async () => (await api.request<MeResponse>('GET', '/me')).user;

  /** Saves the pair only while `/me` confirms it; a failure leaves nothing behind. */
  async function login(username: string, password: string): Promise<AuthUser> {
    const body: TokenRequest = { username, password, device: device?.() };
    const pair = await api.requestPublic<TokenPairResponse>('POST', '/auth/token', body);
    await store.save({ accessToken: pair.accessToken, refreshToken: pair.refreshToken });
    try {
      return await me();
    } catch (error) {
      await store.clear();
      throw error;
    }
  }

  /** User of the saved session, or null if there is none or it can no longer be renewed. */
  async function restore(): Promise<AuthUser | null> {
    if (!(await store.load())) return null;
    try {
      return await me();
    } catch (error) {
      if (error instanceof ApiError && error.code === SESSION_EXPIRED) return null;
      throw error;
    }
  }

  /** Always ends signed out locally, even offline or if the server call fails. */
  async function logout() {
    const tokens = await store.load();
    try {
      if (tokens) await api.revoke(tokens.accessToken);
    } catch {
      // The server session expires by itself; the local one is gone anyway.
    } finally {
      await store.clear();
    }
  }

  /** Keeps this session (the API only revokes the others) and returns the updated user. */
  async function changePassword(currentPassword: string, newPassword: string) {
    await api.request<void>('POST', '/auth/change-password', { currentPassword, newPassword });
    return me();
  }

  /** Sessions stay open; answers with the renamed user. */
  async function changeUsername(username: string, currentPassword: string) {
    const body: ChangeUsernameRequest = { username, currentPassword };
    return (await api.request<MeResponse>('POST', '/auth/change-username', body)).user;
  }

  return { login, restore, logout, changePassword, changeUsername };
}
