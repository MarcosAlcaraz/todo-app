/** Access + refresh token pair of the mobile session (ADR-003). */
export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

/** Where the session lives. The app uses the Android Keystore (`secure-token-store.ts`). */
export interface TokenStore {
  load(): Promise<Tokens | null>;
  save(tokens: Tokens): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory store: tests, and the cache in front of the secure store. */
export function createMemoryTokenStore(initial: Tokens | null = null): TokenStore {
  let current = initial;
  return {
    load: async () => current,
    save: async (tokens) => {
      current = tokens;
    },
    clear: async () => {
      current = null;
    },
  };
}

/** Parses what the secure store holds; anything malformed counts as no session. */
export function parseTokens(raw: string | null): Tokens | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Tokens>;
    return typeof value.accessToken === 'string' &&
      value.accessToken &&
      typeof value.refreshToken === 'string' &&
      value.refreshToken
      ? { accessToken: value.accessToken, refreshToken: value.refreshToken }
      : null;
  } catch {
    return null;
  }
}
