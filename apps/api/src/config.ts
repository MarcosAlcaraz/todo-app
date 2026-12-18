export interface AppConfig {
  databaseUrl: string;
  /** Signs the session cookie (`@fastify/cookie`). */
  sessionSecret: string;
  /** Key of the HMAC-SHA256 stored for session and refresh tokens. */
  tokenSecret: string;
  adminUsername?: string;
  adminPassword?: string;
  /** Cloudflare Turnstile secret. Without it the check is skipped (A-033). */
  turnstileSecretKey?: string;
  /** Allowed `Origin` values for cookie-authenticated state-changing requests (A-016). */
  publicOrigins: string[];
  /** `Secure` flag of the session cookies: COOKIE_SECURE, or true when any public origin is https. */
  cookieSecure: boolean;
  /** AES-256 key (32 bytes) for the encrypted text columns (ADR-004). */
  dataEncryptionKey: Buffer;
  /** VAPID identity for Web Push; absent means Web Push is disabled (all three or none). */
  vapid?: VapidConfig;
  /** Admin panel backups; absent (either variable unset) means the backup routes answer 503. */
  backups?: BackupConfig;
}

export interface BackupConfig {
  /** Folder shared with the backup service (`BACKUP_DIR`). */
  dir: string;
  /** Passphrase of the backup files (`BACKUP_ENCRYPTION_KEY`), handed to the scripts by env. */
  encryptionKey: string;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const VAPID_VARS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

/** All three variables or none; a partial set is a startup error that names them, never their values. */
function readVapid(env: NodeJS.ProcessEnv, problems: string[]): VapidConfig | undefined {
  const values = VAPID_VARS.map((name) => optional(env[name]));
  const missing = VAPID_VARS.filter((_, i) => !values[i]);
  if (missing.length === VAPID_VARS.length) return undefined;
  if (missing.length > 0) {
    problems.push(`${VAPID_VARS.join(', ')} must be set together (missing: ${missing.join(', ')})`);
    return undefined;
  }
  const [publicKey, privateKey, subject] = values as [string, string, string];
  return { publicKey, privateKey, subject };
}

const DATA_KEY_BYTES = 32;

/** Decodes `DATA_ENCRYPTION_KEY` (base64 of 32 bytes); never echoes the value. */
function decodeDataKey(raw: string | undefined, problems: string[]): Buffer {
  const value = optional(raw);
  if (!value) {
    problems.push('DATA_ENCRYPTION_KEY is required (base64 of 32 random bytes)');
    return Buffer.alloc(0);
  }
  const key = /^[A-Za-z0-9+/_-]+={0,2}$/.test(value) ? Buffer.from(value, 'base64') : undefined;
  if (!key || key.length !== DATA_KEY_BYTES) {
    problems.push(`DATA_ENCRYPTION_KEY must be base64 of exactly ${DATA_KEY_BYTES} bytes`);
    return Buffer.alloc(0);
  }
  return key;
}

// The Vite dev servers listen on 127.0.0.1 (apps/*/vite.config.ts), so allow both host names.
export const DEFAULT_PUBLIC_ORIGINS = [
  'http://localhost:5183',
  'http://localhost:5174',
  'http://127.0.0.1:5183',
  'http://127.0.0.1:5174',
];
const MIN_SECRET_LENGTH = 16;

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Reads and validates the environment at startup; throws one error listing every problem. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const problems: string[] = [];

  const required = (name: string, minLength = 1): string => {
    const value = optional(env[name]);
    if (!value) {
      problems.push(`${name} is required`);
      return '';
    }
    if (value.length < minLength) problems.push(`${name} must be at least ${minLength} characters`);
    return value;
  };

  const databaseUrl = required('DATABASE_URL');
  const sessionSecret = required('SESSION_SECRET', MIN_SECRET_LENGTH);
  const tokenSecret = required('TOKEN_SECRET', MIN_SECRET_LENGTH);
  const adminUsername = optional(env.ADMIN_USERNAME);
  const adminPassword = env.ADMIN_PASSWORD ? env.ADMIN_PASSWORD : undefined;
  if (Boolean(adminUsername) !== Boolean(adminPassword)) {
    problems.push('ADMIN_USERNAME and ADMIN_PASSWORD must be set together');
  }

  const origins = optional(env.PUBLIC_ORIGINS)
    ?.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const publicOrigins = origins && origins.length > 0 ? origins : DEFAULT_PUBLIC_ORIGINS;
  // Browsers (Safari) drop `Secure` cookies over plain http, so a self-host over http needs false.
  const cookieSecureRaw = optional(env.COOKIE_SECURE)?.toLowerCase();
  if (cookieSecureRaw && cookieSecureRaw !== 'true' && cookieSecureRaw !== 'false') {
    problems.push('COOKIE_SECURE must be true or false');
  }
  const cookieSecure = cookieSecureRaw
    ? cookieSecureRaw === 'true'
    : publicOrigins.some((o) => o.startsWith('https://'));

  const dataEncryptionKey = decodeDataKey(env.DATA_ENCRYPTION_KEY, problems);
  const vapid = readVapid(env, problems);
  const backupDir = optional(env.BACKUP_DIR);
  const backupKey = optional(env.BACKUP_ENCRYPTION_KEY);
  const backups = backupDir && backupKey ? { dir: backupDir, encryptionKey: backupKey } : undefined;

  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join('; ')}`);

  return {
    databaseUrl,
    sessionSecret,
    tokenSecret,
    adminUsername,
    adminPassword,
    turnstileSecretKey: optional(env.TURNSTILE_SECRET_KEY),
    publicOrigins,
    cookieSecure,
    dataEncryptionKey,
    vapid,
    backups,
  };
}
