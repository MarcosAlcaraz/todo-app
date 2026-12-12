const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Startup notice for instances without Turnstile keys (A-033): signup works, unprotected. */
export function warnIfTurnstileDisabled(
  secretKey: string | undefined,
  log: { warn: (message: string) => void },
): void {
  if (!secretKey) {
    log.warn('TURNSTILE_SECRET_KEY is not set: Turnstile verification is disabled');
  }
}

/** Resolves true when the token is acceptable. */
export type TurnstileVerifier = (token: string | undefined, remoteIp?: string) => Promise<boolean>;

export interface TurnstileOptions {
  /** Injectable in tests; defaults to the global `fetch`. */
  fetchImpl?: typeof fetch;
  warn?: (message: string) => void;
}

/**
 * Cloudflare Turnstile server-side check. Without a secret key it accepts everything and
 * warns once (A-033). With one, a missing token, a rejected token or a network failure is a
 * rejection (fail closed).
 */
export function createTurnstileVerifier(
  secretKey: string | undefined,
  { fetchImpl = fetch, warn = () => {} }: TurnstileOptions = {},
): TurnstileVerifier {
  let warned = false;
  return async (token, remoteIp) => {
    if (!secretKey) {
      if (!warned) {
        warned = true;
        warn('TURNSTILE_SECRET_KEY is not set: Turnstile verification is disabled');
      }
      return true;
    }
    if (!token) return false;
    try {
      const body = new URLSearchParams({ secret: secretKey, response: token });
      if (remoteIp) body.set('remoteip', remoteIp);
      const response = await fetchImpl(SITEVERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return false;
      const result = (await response.json()) as { success?: boolean };
      return result.success === true;
    } catch {
      return false;
    }
  };
}
