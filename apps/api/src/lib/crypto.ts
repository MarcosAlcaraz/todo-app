import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { normalizeEmail } from '@todo/shared';

/** Thrown when a stored value cannot be authenticated or parsed (tampering, wrong row, wrong key). */
export class DecryptionError extends Error {
  constructor(message = 'Encrypted value could not be decrypted') {
    super(message);
    this.name = 'DecryptionError';
  }
}

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

export interface FieldCipher {
  encrypt(plain: string, table: string, column: string, rowId: string): string;
  decrypt(stored: string, table: string, column: string, rowId: string): string;
}

/**
 * AES-256-GCM field cipher (ADR-004). Stored as `v1.<iv b64url>.<ciphertext+tag b64url>`;
 * the AAD `<table>.<column>:<rowId>` binds a value to its row so it cannot be moved.
 */
export function createCipher(key: Buffer): FieldCipher {
  if (key.length !== KEY_BYTES) throw new Error(`Encryption key must be ${KEY_BYTES} bytes`);
  const aad = (table: string, column: string, rowId: string) =>
    Buffer.from(`${table}.${column}:${rowId}`, 'utf8');

  return {
    encrypt(plain, table, column, rowId) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(aad(table, column, rowId));
      const body = Buffer.concat([
        cipher.update(plain, 'utf8'),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
      return `${VERSION}.${iv.toString('base64url')}.${body.toString('base64url')}`;
    },

    decrypt(stored, table, column, rowId) {
      const parts = stored.split('.');
      if (parts.length !== 3 || parts[0] !== VERSION) throw new DecryptionError();
      const iv = Buffer.from(parts[1]!, 'base64url');
      const body = Buffer.from(parts[2]!, 'base64url');
      if (iv.length !== IV_BYTES || body.length < TAG_BYTES) throw new DecryptionError();
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
        decipher.setAAD(aad(table, column, rowId));
        decipher.setAuthTag(body.subarray(body.length - TAG_BYTES));
        return Buffer.concat([
          decipher.update(body.subarray(0, body.length - TAG_BYTES)),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        throw new DecryptionError();
      }
    },
  };
}

/**
 * Blind index of an email (shared-lists): HMAC-SHA256 of the normalized address under a subkey
 * derived with HKDF from the data key, so lookups and uniqueness work without storing the address in
 * clear and without reusing the encryption key itself.
 */
export function createEmailIndex(key: Buffer): (email: string) => string {
  if (key.length !== KEY_BYTES) throw new Error(`Encryption key must be ${KEY_BYTES} bytes`);
  const subkey = Buffer.from(
    hkdfSync('sha256', key, Buffer.alloc(0), 'todo-app/email-index/v1', 32),
  );
  return (email) => createHmac('sha256', subkey).update(normalizeEmail(email)).digest('base64url');
}
