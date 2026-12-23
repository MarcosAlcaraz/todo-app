/**
 * Optional account email (shared-lists): stored encrypted (ADR-004, AAD `users.email:<id>`) with an
 * HMAC blind index (`email_hash`) for exact lookups and uniqueness. There is no SMTP, so the address
 * is never verified; it only lets people of the same server invite each other by it.
 */
import { isEmail, normalizeEmail } from '@todo/shared';
import { and, eq, ne } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';

type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type EmailIndex = (email: string) => string;

export type EmailParse =
  { ok: true; email: string | null } | { ok: false; code: 'email_invalid'; detail: string };

/** `null`, `''` or only spaces clear the email; anything else must look like an address. */
export function parseEmail(raw: unknown): EmailParse {
  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    return { ok: true, email: null };
  }
  if (!isEmail(raw)) {
    return { ok: false, code: 'email_invalid', detail: 'email must be a valid address or null' };
  }
  return { ok: true, email: normalizeEmail(raw) };
}

/** Columns to store for `email` on user `userId` (both null to clear). */
export function emailColumns(
  cipher: FieldCipher,
  emailIndex: EmailIndex,
  userId: string,
  email: string | null,
) {
  return email === null
    ? { emailEnc: null, emailHash: null }
    : {
        emailEnc: cipher.encrypt(email, 'users', 'email', userId),
        emailHash: emailIndex(email),
      };
}

/** Clear-text email of a user row; null when there is none or it cannot be decrypted. */
export function readEmail(cipher: FieldCipher, row: { id: string; emailEnc: string | null }) {
  if (!row.emailEnc) return null;
  try {
    return cipher.decrypt(row.emailEnc, 'users', 'email', row.id);
  } catch (error) {
    if (error instanceof DecryptionError) return null;
    throw error;
  }
}

/** Whether another account already uses this email. */
export async function emailTaken(db: Executor, hash: string, exceptUserId?: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.emailHash, hash), exceptUserId ? ne(users.id, exceptUserId) : undefined))
    .limit(1);
  return row !== undefined;
}

/** Postgres unique violation on the email index (two saves racing); Drizzle wraps it in `cause`. */
export function isEmailConflict(error: unknown) {
  type PgError = { code?: string; constraint?: string };
  const e = error as (PgError & { cause?: PgError }) | null;
  const pg = e?.code ? e : e?.cause;
  return pg?.code === '23505' && pg.constraint === 'users_email_hash_uq';
}
