import type { AuthUser } from '@todo/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createApiClient } from './lib/api';
import { createSecureTokenStore, serverStore } from './lib/secure-token-store';
import { createSession } from './lib/session';

type State =
  | { status: 'loading' }
  | { status: 'noServer' }
  | { status: 'offline' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: AuthUser };

interface SessionValue {
  state: State;
  /** Server in use (validated), or null before the user picks one. */
  server: string | null;
  /** Saves a server already validated with resolveServer(). */
  selectServer(url: string): Promise<void>;
  /** Signs out and forgets the server: back to the server screen. */
  changeServer(): Promise<void>;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  retry(): void;
}

const SessionContext = createContext<SessionValue | null>(null);

// One client for the whole app. The server is read on every call, so changing it needs no
// new client; the provider subscribes to session expiry.
let currentServer: string | null = null;
const expiryListeners = new Set<() => void>();
const store = createSecureTokenStore();
export const api = createApiClient({
  baseUrl: () => currentServer,
  store,
  onSessionExpired: () => expiryListeners.forEach((listener) => listener()),
});
const session = createSession({ api, store });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [server, setServer] = useState<string | null>(null);

  // Only sets state when storage/the API answer, so the first run inside the effect is safe.
  const load = useCallback(() => {
    serverStore
      .load()
      .then(async (saved) => {
        currentServer = saved;
        setServer(saved);
        if (!saved) return setState({ status: 'noServer' });
        const user = await session.restore();
        setState(user ? { status: 'signedIn', user } : { status: 'signedOut' });
      })
      // The saved session is kept: a network error is not a logout.
      .catch(() => setState({ status: 'offline' }));
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    load();
  }, [load]);

  useEffect(() => {
    const onExpired = () => setState({ status: 'signedOut' });
    expiryListeners.add(onExpired);
    load();
    return () => {
      expiryListeners.delete(onExpired);
    };
  }, [load]);

  const value = useMemo<SessionValue>(
    () => ({
      state,
      server,
      retry,
      async selectServer(url) {
        await serverStore.save(url);
        currentServer = url;
        setServer(url);
        setState({ status: 'signedOut' });
      },
      async changeServer() {
        // Tokens belong to the old server: revoke them there (best effort) before forgetting it.
        await session.logout();
        await serverStore.clear();
        currentServer = null;
        setServer(null);
        setState({ status: 'noServer' });
      },
      async login(username, password) {
        const user = await session.login(username.trim().toLowerCase(), password);
        setState({ status: 'signedIn', user });
      },
      async logout() {
        await session.logout();
        setState({ status: 'signedOut' });
      },
      async changePassword(currentPassword, newPassword) {
        const user = await session.changePassword(currentPassword, newPassword);
        setState({ status: 'signedIn', user });
      },
    }),
    [state, server, retry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
