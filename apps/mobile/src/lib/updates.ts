/** Release of the GitHub API, only the fields used here. */
export interface GithubRelease {
  tag_name: string;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string }[];
}

export const TAG_PREFIX = 'mobile-v';
/** Minimum gap between GitHub queries: the app checks on every open, within GitHub's anonymous limit. */
export const CHECK_EVERY_MS = 15 * 60 * 1000;

/** `1.2.3` → [1, 2, 3]; anything else → null. */
export function parseVersion(value: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Negative if a < b, 0 if equal, positive if a > b; invalid versions sort lowest. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return (x ? 1 : 0) - (y ? 1 : 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Highest published `mobile-v*` release that carries an APK. */
export function latestMobileRelease(releases: readonly GithubRelease[]) {
  let best: { version: string; url: string } | null = null;
  for (const release of releases) {
    if (release.draft || release.prerelease || !release.tag_name.startsWith(TAG_PREFIX)) continue;
    if (!release.assets.some((asset) => asset.name.toLowerCase().endsWith('.apk'))) continue;
    const version = release.tag_name.slice(TAG_PREFIX.length);
    if (!parseVersion(version)) continue;
    if (!best || compareVersions(version, best.version) > 0) {
      best = { version, url: release.html_url };
    }
  }
  return best;
}

/** The update to announce, if any: newer than the installed version (shown until it is installed). */
export function updateToAnnounce(
  latest: { version: string; url: string } | null,
  installed: string,
) {
  if (!latest || compareVersions(latest.version, installed) <= 0) return null;
  return latest;
}

export const shouldCheck = (lastCheck: number | null, now: number) =>
  lastCheck === null || now - lastCheck >= CHECK_EVERY_MS || now < lastCheck;

/** `owner/repo` with safe characters only; anything else disables the check. */
export const isRepo = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
