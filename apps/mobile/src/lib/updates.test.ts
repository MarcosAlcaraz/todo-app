import { describe, expect, it } from 'vitest';
import {
  CHECK_EVERY_MS,
  compareVersions,
  isRepo,
  latestMobileRelease,
  shouldCheck,
  updateToAnnounce,
  type GithubRelease,
} from './updates';

const release = (tag: string, extra: Partial<GithubRelease> = {}): GithubRelease => ({
  tag_name: tag,
  html_url: `https://example.com/${tag}`,
  draft: false,
  prerelease: false,
  assets: [{ name: 'todo.apk' }],
  ...extra,
});

describe('update check', () => {
  it('compares semantic versions numerically', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.2.1', '0.3.0')).toBeLessThan(0);
    expect(compareVersions('nope', '0.0.1')).toBeLessThan(0);
  });

  it('picks the highest published mobile release with an APK', () => {
    expect(
      latestMobileRelease([
        release('mobile-v0.2.0'),
        release('mobile-v0.10.0'),
        release('mobile-v0.11.0', { draft: true }),
        release('mobile-v0.12.0', { prerelease: true }),
        release('mobile-v0.13.0', { assets: [{ name: 'notes.txt' }] }),
        release('v9.0.0'),
        release('mobile-vbeta'),
      ]),
    ).toEqual({ version: '0.10.0', url: 'https://example.com/mobile-v0.10.0' });
    expect(latestMobileRelease([])).toBeNull();
  });

  it('announces only a newer, not dismissed version', () => {
    const latest = { version: '0.4.0', url: 'u' };
    expect(updateToAnnounce(latest, '0.3.0', null)).toBe(latest);
    expect(updateToAnnounce(latest, '0.4.0', null)).toBeNull();
    expect(updateToAnnounce(latest, '0.3.0', '0.4.0')).toBeNull();
    expect(updateToAnnounce({ version: '0.5.0', url: 'u' }, '0.3.0', '0.4.0')).not.toBeNull();
    expect(updateToAnnounce(null, '0.3.0', null)).toBeNull();
  });

  it('checks at most once a day', () => {
    expect(shouldCheck(null, 1000)).toBe(true);
    expect(shouldCheck(1000, 1000 + CHECK_EVERY_MS - 1)).toBe(false);
    expect(shouldCheck(1000, 1000 + CHECK_EVERY_MS)).toBe(true);
    expect(shouldCheck(5000, 1000)).toBe(true);
  });

  it('accepts only owner/repo', () => {
    expect(isRepo('owner/todo-app')).toBe(true);
    expect(isRepo('')).toBe(false);
    expect(isRepo('owner/repo/../x')).toBe(false);
    expect(isRepo(undefined)).toBe(false);
  });
});
