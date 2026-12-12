import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type ApiUser } from '../../api/client';

interface AuthState {
  /** `undefined` while the session is being checked, `null` when signed out. */
  user: ApiUser | null | undefined;
  setUser: (user: ApiUser | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    api
      .session()
      .then((u) => active && setUser(u))
      // Network or server failure: treat as signed out.
      .catch(() => active && setUser(null));
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(() => ({ user, setUser }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
