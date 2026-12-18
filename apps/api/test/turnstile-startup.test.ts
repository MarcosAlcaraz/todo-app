import { describe, expect, it, vi } from 'vitest';
import { warnIfTurnstileDisabled } from '../src/modules/auth/turnstile.js';

describe('Turnstile startup notice (AC-70.2.3)', () => {
  it('warns at startup when TURNSTILE_SECRET_KEY is not set', () => {
    const log = { warn: vi.fn() };
    warnIfTurnstileDisabled(undefined, log);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(String(log.warn.mock.calls[0]?.[0])).toMatch(/Turnstile .*disabled/i);
  });

  it('stays silent when the secret key is configured', () => {
    const log = { warn: vi.fn() };
    warnIfTurnstileDisabled('secret', log);
    expect(log.warn).not.toHaveBeenCalled();
  });
});
