import { createHmac, randomBytes } from 'node:crypto';

/** 32 random bytes, base64url. This is what the client holds; the database never sees it. */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** HMAC-SHA256 (hex) with `TOKEN_SECRET`: what `sessions` and `refresh_tokens` store. */
export function hashToken(secret: string, token: string): string {
  return createHmac('sha256', secret).update(token).digest('hex');
}
