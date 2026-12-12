import * as SecureStore from 'expo-secure-store';
import { parseTokens, type TokenStore, type Tokens } from './token-store';

const SESSION_KEY = 'todo.session';
const SERVER_KEY = 'todo.server';

/**
 * Tokens in the Android Keystore (expo-secure-store), with a memory copy so each API call
 * does not hit the Keystore. Never logged, never sent anywhere but the chosen server.
 */
export function createSecureTokenStore(): TokenStore {
  let cache: Tokens | null | undefined;
  return {
    async load() {
      if (cache === undefined) cache = parseTokens(await SecureStore.getItemAsync(SESSION_KEY));
      return cache;
    },
    async save(tokens) {
      await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(tokens));
      cache = tokens;
    },
    async clear() {
      cache = null;
      await SecureStore.deleteItemAsync(SESSION_KEY);
    },
  };
}

/** The server the user chose (validated before saving). */
export const serverStore = {
  load: () => SecureStore.getItemAsync(SERVER_KEY),
  save: (url: string) => SecureStore.setItemAsync(SERVER_KEY, url),
  clear: () => SecureStore.deleteItemAsync(SERVER_KEY),
};
