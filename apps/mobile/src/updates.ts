import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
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
const DISMISSED_KEY = 'todo.updates.dismissed';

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

export async function dismissUpdate(version: string) {
  await SecureStore.setItemAsync(DISMISSED_KEY, version);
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

/**
 * The newer version to announce, or null. Asks GitHub at most once a day (no credentials, no
 * data about the user) and otherwise answers from the last result; errors are silent.
 */
export async function checkForUpdate(now = Date.now()) {
  if (!updatesRepo || !(await updatesEnabled())) return null;
  let latest = readLatest(await SecureStore.getItemAsync(LATEST_KEY));
  const last = Number(await SecureStore.getItemAsync(LAST_CHECK_KEY));
  if (shouldCheck(Number.isFinite(last) && last > 0 ? last : null, now)) {
    try {
      const res = await fetch(`https://api.github.com/repos/${updatesRepo}/releases?per_page=30`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        latest = latestMobileRelease((await res.json()) as GithubRelease[]);
        await SecureStore.setItemAsync(LATEST_KEY, JSON.stringify(latest));
        await SecureStore.setItemAsync(LAST_CHECK_KEY, String(now));
      }
    } catch {
      // Offline or GitHub unavailable: try again next time.
    }
  }
  return updateToAnnounce(latest, installedVersion, await SecureStore.getItemAsync(DISMISSED_KEY));
}
