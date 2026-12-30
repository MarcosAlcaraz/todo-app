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
import { deviceLabel } from './lib/device';
import { createSecureTokenStore, serverStore } from './lib/secure-token-store';
import { createSession } from './lib/session';
import { createTodoApi } from './lib/todo-api';
import { undoQueue } from './lib/undo';
import {
  clearReminders,
  defineBackgroundSync,
  startBackgroundSync,
  stopBackgroundSync,
  syncReminders,
} from './notifications';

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
  changeUsername(username: string, currentPassword: string): Promise<void>;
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
  onSessionExpired: () => {
    void forgetReminders();
    expiryListeners.forEach((listener) => listener());
  },
});
const session = createSession({ api, store, device: deviceLabel });
/** Lists, tasks, subtasks and tags of the signed-in user. */
export const todo = createTodoApi(api);

/** Reminders belong to the session: drop them (best effort) when it ends. */
async function forgetReminders() {
  // A delete waiting behind «Deshacer» goes out while the session is still valid.
  undoQueue.flush();
  await Promise.allSettled([clearReminders(), stopBackgroundSync()]);
}

/** Starts reminder sync for a signed-in session: now, and periodically in the background. */
export function startReminderSync() {
  void syncReminders(todo).catch(() => undefined);
  void startBackgroundSync().catch(() => undefined);
}

// Runs headless too (app closed): the server comes from storage, the tokens from the store.
defineBackgroundSync(async () => {
  currentServer ??= await serverStore.load();
  if (currentServer && (await store.load())) await syncReminders(todo);
});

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
        await forgetReminders();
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
        await forgetReminders();
        await session.logout();
        setState({ status: 'signedOut' });
      },
      async changeUsername(username, currentPassword) {
        const user = await session.changeUsername(username, currentPassword);
        setState({ status: 'signedIn', user });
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
