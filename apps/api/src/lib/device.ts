import type { FastifyRequest } from 'fastify';

const MAX = 100;

/** «Firefox · Linux», «Chrome · Android»… from a User-Agent; null when unknown. */
export function labelFromUserAgent(ua: string | undefined): string | null {
  if (!ua) return null;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser\//.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : null;
  const label = [browser, os].filter(Boolean).join(' · ');
  return label || null;
}

/**
 * Device label of a new session: the one the app sends (`device`, e.g. «Pixel 8 · Android 15»),
 * cleaned up, or one derived from the User-Agent.
 */
export function deviceOf(request: FastifyRequest): string | null {
  const body =
    request.body && typeof request.body === 'object'
      ? (request.body as Record<string, unknown>)
      : {};
  if (typeof body.device === 'string') {
    // Control characters never belong in a label.
    const clean = [...body.device]
      .filter((ch) => ch.charCodeAt(0) > 0x1f && ch.charCodeAt(0) !== 0x7f)
      .join('')
      .trim()
      .slice(0, MAX);
    if (clean) return clean;
  }
  return labelFromUserAgent(request.headers['user-agent'])?.slice(0, MAX) ?? null;
}
