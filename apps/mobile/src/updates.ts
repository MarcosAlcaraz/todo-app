import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  isRepo,
  latestMobileRelease,
  shouldCheck,
  updateToAnnounce,
  type GithubRelease,
} from './lib/updates';

const ENABLED_KEY = 'todo.updates.enabled';
const LAST_CHECK_KEY = 'todo.updates.lastCheck';
const LATEST_KEY = 'todo.updates.latest';

/** Repo whose releases announce new versions; null when this build has the check disabled. */
export const updatesRepo: string | null = (() => {
  const value: unknown = Constants.expoConfig?.extra?.updatesRepo;
  return isRepo(value) ? value : null;
})();

export const installedVersion = Constants.expoConfig?.version ?? '0.0.0';

export async function updatesEnabled() {
  return updatesRepo !== null && (await SecureStore.getItemAsync(ENABLED_KEY)) !== 'false';
}

export async function setUpdatesEnabled(enabled: boolean) {
  await SecureStore.setItemAsync(ENABLED_KEY, enabled ? 'true' : 'false');
}

function readLatest(raw: string | null): { version: string; url: string } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { version?: unknown; url?: unknown };
    return typeof value.version === 'string' &&
      typeof value.url === 'string' &&
      value.url.startsWith('https://github.com/')
      ? { version: value.version, url: value.url }
      : null;
  } catch {
    return null;
  }
}

let pending: Promise<{ version: string; url: string } | null> | null = null;

/**
 * The newer version to announce, or null. Asks GitHub at most every 15 minutes (no credentials,
 * no data about the user) and otherwise answers from the last result; errors are silent.
 */
export function checkForUpdate(now = Date.now()) {
  // Focus and foreground events arrive together on launch: share one query.
  pending ??= runCheck(now).finally(() => {
    pending = null;
  });
  return pending;
}

async function runCheck(now: number) {
  if (!updatesRepo || !(await updatesEnabled())) return null;
  let latest = readLatest(await SecureStore.getItemAsync(LATEST_KEY));
  const last = Number(await SecureStore.getItemAsync(LAST_CHECK_KEY));
  if (shouldCheck(Number.isFinite(last) && last > 0 ? last : null, now)) {
    try {
      const res = await fetch(`https://api.github.com/repos/${updatesRepo}/releases?per_page=30`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      // Any answer (also 403/429 rate limits) waits for the next window; only offline retries.
      await SecureStore.setItemAsync(LAST_CHECK_KEY, String(now));
      if (res.ok) {
        latest = latestMobileRelease((await res.json()) as GithubRelease[]);
        await SecureStore.setItemAsync(LATEST_KEY, JSON.stringify(latest));
      }
    } catch {
      // Offline or GitHub unavailable: keep the last result and try again next time.
    }
  }
  return updateToAnnounce(latest, installedVersion);
}

/**
 * The update to show on the home screen: checked when the screen gains focus (app opened, back
 * from Account) and whenever the app returns to the foreground.
 */
export function useAvailableUpdate() {
  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);
  const alive = useRef(true);
  const refresh = useCallback(() => {
    void checkForUpdate().then((found) => {
      if (alive.current) setUpdate(found);
    });
  }, []);
  useEffect(() => {
    alive.current = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      alive.current = false;
      subscription.remove();
    };
  }, [refresh]);
  useFocusEffect(refresh);
  return update;
}
