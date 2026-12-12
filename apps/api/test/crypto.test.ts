import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DecryptionError, createCipher } from '../src/lib/crypto.js';

const cipher = createCipher(randomBytes(32));
const ID = '0b0f5c1e-6a57-4a52-9a31-1d2f3e4a5b6c';

describe('field cipher (AES-256-GCM)', () => {
  it('round-trips and uses the v1.<iv>.<ct+tag> format', () => {
    const stored = cipher.encrypt('Comprar leche', 'tasks', 'title', ID);
    expect(stored).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(stored).not.toContain('Comprar');
    expect(cipher.decrypt(stored, 'tasks', 'title', ID)).toBe('Comprar leche');
  });

  it('encrypts the same text differently each time', () => {
    const a = cipher.encrypt('igual', 'tasks', 'title', ID);
    const b = cipher.encrypt('igual', 'tasks', 'title', ID);
    expect(a).not.toBe(b);
  });

  it('throws a typed error when a byte is altered', () => {
    const stored = cipher.encrypt('texto', 'tasks', 'title', ID);
    const [version, iv, body] = stored.split('.') as [string, string, string];
    const flipped = (body[0] === 'A' ? 'B' : 'A') + body.slice(1);
    expect(() => cipher.decrypt(`${version}.${iv}.${flipped}`, 'tasks', 'title', ID)).toThrow(
      DecryptionError,
    );
  });

  it('throws when the value is moved to another row, column or table', () => {
    const stored = cipher.encrypt('texto', 'tasks', 'title', ID);
    expect(() => cipher.decrypt(stored, 'tasks', 'title', randomBytes(4).toString('hex'))).toThrow(
      DecryptionError,
    );
    expect(() => cipher.decrypt(stored, 'tasks', 'notes', ID)).toThrow(DecryptionError);
    expect(() => cipher.decrypt(stored, 'lists', 'title', ID)).toThrow(DecryptionError);
  });

  it('rejects malformed values and wrong key sizes', () => {
    expect(() => cipher.decrypt('plain text', 'tasks', 'title', ID)).toThrow(DecryptionError);
    expect(() => createCipher(randomBytes(16))).toThrow(/32 bytes/);
  });
});
