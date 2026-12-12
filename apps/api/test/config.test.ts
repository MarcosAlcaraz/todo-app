import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  SESSION_SECRET: 'session-secret-0123456789',
  TOKEN_SECRET: 'token-secret-0123456789',
};

describe('loadConfig VAPID', () => {
  const withKey = { ...base, DATA_ENCRYPTION_KEY: randomBytes(32).toString('base64') };

  it('reads the three variables together and leaves Web Push off when none is set', () => {
    expect(loadConfig(withKey).vapid).toBeUndefined();
    const config = loadConfig({
      ...withKey,
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
      VAPID_SUBJECT: 'mailto:ops@example.test',
    });
    expect(config.vapid).toEqual({
      publicKey: 'pub',
      privateKey: 'priv',
      subject: 'mailto:ops@example.test',
    });
  });

  it('refuses a partial set naming the variables without printing the values', () => {
    let message = '';
    try {
      loadConfig({
        ...withKey,
        VAPID_PUBLIC_KEY: 'pub',
        VAPID_PRIVATE_KEY: 'secret-private-value',
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(
      /VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT must be set together/,
    );
    expect(message).toContain('missing: VAPID_SUBJECT');
    expect(message).not.toContain('secret-private-value');
  });
});

describe('loadConfig DATA_ENCRYPTION_KEY', () => {
  it('decodes a base64 32-byte key into a Buffer', () => {
    const key = randomBytes(32);
    const config = loadConfig({ ...base, DATA_ENCRYPTION_KEY: key.toString('base64') });
    expect(config.dataEncryptionKey.equals(key)).toBe(true);
  });

  it('refuses a missing key with a clear message (AC-30.6.5)', () => {
    expect(() => loadConfig(base)).toThrow(/DATA_ENCRYPTION_KEY is required/);
  });

  it('refuses a key that is not 32 bytes without printing it (AC-30.6.5)', () => {
    const short = randomBytes(16).toString('base64');
    let message = '';
    try {
      loadConfig({ ...base, DATA_ENCRYPTION_KEY: short });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/DATA_ENCRYPTION_KEY must be base64 of exactly 32 bytes/);
    expect(message).not.toContain(short);
  });
});
