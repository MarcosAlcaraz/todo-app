import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PUBLIC_ORIGINS, loadConfig } from '../src/config.js';
import { checkPasswordPolicy, hashPassword, verifyPassword } from '../src/modules/auth/password.js';
import { generateToken, hashToken } from '../src/modules/auth/tokens.js';
import { createTurnstileVerifier } from '../src/modules/auth/turnstile.js';

describe('password hashing and policy', () => {
  it('stores an argon2id hash that never contains the password (AC-20.1.5)', async () => {
    const password = 'correct-horse-battery';
    const hash = await hashPassword(password);
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain(password);
    expect(await verifyPassword(hash, password)).toBe(true);
    expect(await verifyPassword(hash, 'another-password-1')).toBe(false);
  });

  it('enforces RN-002: 10–128 characters and not a common password', () => {
    expect(checkPasswordPolicy('short')).toBe('too_short');
    expect(checkPasswordPolicy('x'.repeat(129))).toBe('too_long');
    expect(checkPasswordPolicy('1234567890')).toBe('too_common');
    expect(checkPasswordPolicy('x'.repeat(128))).toBeNull();
    expect(checkPasswordPolicy('correct-horse-battery')).toBeNull();
  });
});

describe('token hashing', () => {
  it('generates 32 random bytes and hashes them with HMAC-SHA256 keyed by the secret', () => {
    const a = generateToken();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(generateToken()).not.toBe(a);
    const hash = hashToken('secret-one', a);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken('secret-one', a)).toBe(hash);
    expect(hashToken('secret-two', a)).not.toBe(hash);
  });
});

describe('Turnstile verifier', () => {
  it('skips with one warning without a secret, and fails closed with one', async () => {
    const warn = vi.fn();
    const open = createTurnstileVerifier(undefined, { warn });
    expect(await open(undefined)).toBe(true);
    expect(await open('x')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);

    const fetchImpl = vi.fn(async () => Response.json({ success: false }));
    const closed = createTurnstileVerifier('secret', { fetchImpl: fetchImpl as never });
    expect(await closed(undefined)).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await closed('bad-token')).toBe(false);

    const ok = createTurnstileVerifier('secret', {
      fetchImpl: (async () => Response.json({ success: true })) as never,
    });
    expect(await ok('good-token')).toBe(true);
    const down = createTurnstileVerifier('secret', {
      fetchImpl: (async () => {
        throw new Error('network');
      }) as never,
    });
    expect(await down('good-token')).toBe(false);
  });
});

describe('loadConfig', () => {
  it('validates required variables and applies defaults', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL is required.*SESSION_SECRET/);
    expect(() =>
      loadConfig({
        DATABASE_URL: 'postgres://x',
        SESSION_SECRET: 'a'.repeat(16),
        TOKEN_SECRET: 'b'.repeat(16),
        ADMIN_USERNAME: 'admin',
      }),
    ).toThrow(/set together/);
    const config = loadConfig({
      DATABASE_URL: 'postgres://x',
      SESSION_SECRET: 'a'.repeat(16),
      TOKEN_SECRET: 'b'.repeat(16),
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    });
    expect(config.publicOrigins).toEqual(DEFAULT_PUBLIC_ORIGINS);
    // pnpm dev serves the web on 127.0.0.1: its writes must not get 403 forbidden_origin.
    expect(config.publicOrigins).toContain('http://127.0.0.1:5183');
    expect(config.turnstileSecretKey).toBeUndefined();
    expect(config.cookieSecure).toBe(false);
  });

  it('marks cookies Secure for https origins unless COOKIE_SECURE overrides it', () => {
    const base = {
      DATABASE_URL: 'postgres://x',
      SESSION_SECRET: 'a'.repeat(16),
      TOKEN_SECRET: 'b'.repeat(16),
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    };
    const https = {
      ...base,
      PUBLIC_ORIGINS: 'https://todo.example.com,https://admin.todo.example.com',
    };
    expect(loadConfig(https).cookieSecure).toBe(true);
    expect(loadConfig({ ...https, COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
    expect(loadConfig({ ...base, COOKIE_SECURE: 'TRUE' }).cookieSecure).toBe(true);
    expect(() => loadConfig({ ...base, COOKIE_SECURE: 'yes' })).toThrow(/COOKIE_SECURE/);
  });
});
