import { randomUUID } from 'node:crypto';
import type { AuthUser, TokenPairResponse } from '@todo/shared';
import type { AppConfig } from '../../config.js';
import type { Database } from '../../db/client.js';
import { createCipher, createEmailIndex } from '../../lib/crypto.js';
import { users } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import { emailColumns, emailTaken, isEmailConflict, parseEmail } from '../sharing/email.js';
import { INITIAL_LIST_NAME, appendList } from '../lists/service.js';
import {
  checkPasswordPolicy,
  fakeVerifyPassword,
  hashPassword,
  verifyPassword,
} from './password.js';
import * as repo from './repository.js';
import { generateToken, hashToken } from './tokens.js';

export const WEB_SESSION_DAYS = 30;
export const ACCESS_TOKEN_MINUTES = 15;
export const REFRESH_TOKEN_DAYS = 30;
/** A web session is renewed at most once per hour. */
export const SESSION_RENEW_AFTER_MS = 60 * 60 * 1000;

const USERNAME_PATTERN = /^[a-z0-9._]{3,32}$/;

const addMs = (date: Date, ms: number) => new Date(date.getTime() + ms);
const DAY = 24 * 60 * 60 * 1000;

/** The admin panel session is fixed at 8 hours (A-015): no sliding renewal. */
export const ADMIN_SESSION_HOURS = 8;

/** Same shape the clients read (`@todo/shared`). */
export type PublicUser = AuthUser;

export const toPublicUser = (user: repo.UserRow): PublicUser => ({
  id: user.id,
  username: user.username,
  role: user.role,
  mustChangePassword: user.mustChangePassword,
  welcomeDismissed: user.welcomeDismissedAt !== null,
});

/** Trim + lowercase; null when the result does not match `^[a-z0-9._]{3,32}$`. */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const username = raw.trim().toLowerCase();
  return USERNAME_PATTERN.test(username) ? username : null;
}

export type AuthFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'username_taken' }
  | { ok: false; code: 'email_taken' }
  | { ok: false; code: 'invalid_credentials' }
  | { ok: false; code: 'account_disabled' }
  | { ok: false; code: 'forbidden' }
  | { ok: false; code: 'password_change_required' }
  | { ok: false; code: 'too_many_attempts'; retryAfterSeconds: number };

export interface AuthServiceDeps {
  db: Database;
  config: Pick<AppConfig, 'tokenSecret' | 'dataEncryptionKey'>;
}

export function createAuthService({ db, config }: AuthServiceDeps) {
  const cipher = createCipher(config.dataEncryptionKey);
  const emailIndex = createEmailIndex(config.dataEncryptionKey);
  const hash = (token: string) => hashToken(config.tokenSecret, token);

  async function createWebSession(executor: repo.Executor, userId: string, device: string | null) {
    const token = generateToken();
    const expiresAt = addMs(new Date(), WEB_SESSION_DAYS * DAY);
    await repo.insertSession(executor, {
      userId,
      kind: 'web',
      tokenHash: hash(token),
      expiresAt,
      device,
    });
    return { token, expiresAt };
  }

  /** `rawEmail` is optional (shared-lists): absent, null or empty means none. */
  async function register(
    rawUsername: unknown,
    password: unknown,
    device: string | null = null,
    rawEmail: unknown = null,
  ) {
    const username = normalizeUsername(rawUsername);
    if (!username) {
      return {
        ok: false,
        code: 'invalid_input',
        detail: 'username must be 3-32 characters: a-z, 0-9, "." or "_"',
      } as const;
    }
    if (typeof password !== 'string') {
      return { ok: false, code: 'invalid_input', detail: 'password is required' } as const;
    }
    const problem = checkPasswordPolicy(password);
    if (problem)
      return { ok: false, code: 'invalid_input', detail: `password: ${problem}` } as const;

    const email = parseEmail(rawEmail ?? null);
    if (!email.ok) return { ok: false, code: 'invalid_input', detail: email.detail } as const;
    if (await repo.findUserByUsername(db, username)) {
      return { ok: false, code: 'username_taken' } as const;
    }
    if (email.email && (await emailTaken(db, emailIndex(email.email)))) {
      return { ok: false, code: 'email_taken' } as const;
    }
    const passwordHash = await hashPassword(password);
    try {
      return await db.transaction(async (tx) => {
        const user = await repo.insertUser(tx, { username, passwordHash, role: 'user' });
        if (email.email) {
          await tx
            .update(users)
            .set(emailColumns(cipher, emailIndex, user.id, email.email))
            .where(eq(users.id, user.id));
        }
        // AC-30.1.1: every new account starts with the list `Tareas`, in the same transaction.
        await appendList(tx, cipher, user.id, INITIAL_LIST_NAME, { inbox: true });
        const session = await createWebSession(tx, user.id, device);
        return { ok: true, user: toPublicUser(user), session } as const;
      });
    } catch (error) {
      if (isEmailConflict(error)) return { ok: false, code: 'email_taken' } as const;
      if (repo.isUniqueViolation(error)) return { ok: false, code: 'username_taken' } as const;
      throw error;
    }
  }

  /** Shared by web login and mobile token issue: throttle, generic 401, disabled ⇒ 403. */
  async function authenticateCredentials(
    rawUsername: unknown,
    password: unknown,
  ): Promise<{ ok: true; user: repo.UserRow } | AuthFailure> {
    const username = normalizeUsername(rawUsername);
    if (
      typeof rawUsername !== 'string' ||
      typeof password !== 'string' ||
      !rawUsername ||
      !password
    ) {
      return { ok: false, code: 'invalid_input', detail: 'username and password are required' };
    }
    // A malformed name cannot exist, but it is throttled and answered like any bad login.
    const throttleKey = (username ?? rawUsername.trim().toLowerCase()).slice(0, 64);

    const locked = await repo.lockedSeconds(db, throttleKey);
    if (locked > 0) return { ok: false, code: 'too_many_attempts', retryAfterSeconds: locked };

    const user = username ? await repo.findUserByUsername(db, username) : undefined;
    const valid = user ? await verifyPassword(user.passwordHash, password) : false;
    if (!user) await fakeVerifyPassword(password);
    // An expired temporary password answers like a wrong one (and counts as a failure).
    const tempExpired =
      user?.mustChangePassword === true &&
      user.tempPasswordExpiresAt !== null &&
      user.tempPasswordExpiresAt <= new Date();
    if (!user || !valid || tempExpired) {
      await repo.recordLoginFailure(db, throttleKey);
      return { ok: false, code: 'invalid_credentials' };
    }
    await repo.clearLoginFailures(db, throttleKey);
    if (user.status !== 'active') return { ok: false, code: 'account_disabled' };
    return { ok: true, user };
  }

  async function login(username: unknown, password: unknown, device: string | null = null) {
    const result = await authenticateCredentials(username, password);
    if (!result.ok) return result;
    const session = await createWebSession(db, result.user.id, device);
    await repo.touchLastAccess(db, result.user.id);
    return { ok: true, user: toPublicUser(result.user), session } as const;
  }

  /** Admin panel login: only active admins without a pending password change get a session. */
  async function adminLogin(username: unknown, password: unknown) {
    const result = await authenticateCredentials(username, password);
    if (!result.ok) return result;
    if (result.user.role !== 'admin') return { ok: false, code: 'forbidden' } as const;
    if (result.user.mustChangePassword) {
      return { ok: false, code: 'password_change_required' } as const;
    }
    const token = generateToken();
    const expiresAt = addMs(new Date(), ADMIN_SESSION_HOURS * 60 * 60 * 1000);
    await repo.insertSession(db, {
      userId: result.user.id,
      kind: 'admin',
      tokenHash: hash(token),
      expiresAt,
    });
    await repo.touchLastAccess(db, result.user.id);
    return { ok: true, user: toPublicUser(result.user), session: { token, expiresAt } } as const;
  }

  /** Own password change: keeps the current session, closes the rest, clears the forced change. */
  async function changePassword(
    user: PublicUser,
    currentSessionId: string | undefined,
    currentPassword: unknown,
    newPassword: unknown,
  ) {
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return {
        ok: false,
        code: 'invalid_input',
        detail: 'currentPassword and newPassword are required',
      } as const;
    }
    const row = await repo.findUserById(db, user.id);
    if (!row || !(await verifyPassword(row.passwordHash, currentPassword))) {
      return { ok: false, code: 'invalid_credentials' } as const;
    }
    const problem = checkPasswordPolicy(newPassword);
    if (problem) {
      return { ok: false, code: 'invalid_input', detail: `newPassword: ${problem}` } as const;
    }
    const passwordHash = await hashPassword(newPassword);
    await db.transaction(async (tx) => {
      await repo.setPassword(tx, user.id, { passwordHash, mustChange: false, tempExpiresAt: null });
      await repo.deleteSessionsOfUser(tx, user.id, currentSessionId);
    });
    return { ok: true } as const;
  }

  /** Own username change: needs the password; sessions stay open. */
  async function changeUsername(user: PublicUser, rawUsername: unknown, currentPassword: unknown) {
    const username = normalizeUsername(rawUsername);
    if (!username || typeof currentPassword !== 'string') {
      return {
        ok: false,
        code: 'invalid_input',
        detail:
          'currentPassword and a username of 3-32 characters (a-z, 0-9, "." or "_") are required',
      } as const;
    }
    const row = await repo.findUserById(db, user.id);
    if (!row || !(await verifyPassword(row.passwordHash, currentPassword))) {
      return { ok: false, code: 'invalid_credentials' } as const;
    }
    try {
      const updated = await repo.setUsername(db, user.id, username);
      if (!updated) return { ok: false, code: 'invalid_credentials' } as const;
      return { ok: true, user: toPublicUser(updated) } as const;
    } catch (error) {
      if (repo.isUniqueViolation(error)) return { ok: false, code: 'username_taken' } as const;
      throw error;
    }
  }

  async function logout(token: string) {
    await repo.deleteSessionByTokenHash(db, hash(token));
  }

  /** Resolves a presented token to a live session of an active user. */
  async function resolveSession(token: string, kind: 'web' | 'mobile' | 'admin') {
    const found = await repo.findActiveSession(db, hash(token));
    if (!found || found.session.kind !== kind) return null;
    return found;
  }

  /** Web sliding expiration: extend at most once an hour. Returns the new expiry if renewed. */
  async function renewWebSession(session: { id: string; lastUsedAt: Date }) {
    const now = new Date();
    if (now.getTime() - session.lastUsedAt.getTime() < SESSION_RENEW_AFTER_MS) return null;
    const expiresAt = addMs(now, WEB_SESSION_DAYS * DAY);
    await repo.slideSession(db, session.id, expiresAt);
    return expiresAt;
  }

  async function issueMobilePair(executor: repo.Executor, sessionId: string, familyId: string) {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    const now = new Date();
    const accessExpiresAt = addMs(now, ACCESS_TOKEN_MINUTES * 60 * 1000);
    await repo.insertRefreshToken(executor, {
      sessionId,
      familyId,
      tokenHash: hash(refreshToken),
      expiresAt: addMs(now, REFRESH_TOKEN_DAYS * DAY),
    });
    return {
      accessToken,
      accessTokenHash: hash(accessToken),
      accessExpiresAt,
      refreshToken,
    };
  }

  const pairBody = (pair: { accessToken: string; refreshToken: string }): TokenPairResponse => ({
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_MINUTES * 60,
  });

  async function issueTokens(username: unknown, password: unknown, device: string | null = null) {
    const result = await authenticateCredentials(username, password);
    if (!result.ok) return result;
    const body = await db.transaction(async (tx) => {
      const session = await repo.insertSession(tx, {
        userId: result.user.id,
        kind: 'mobile',
        tokenHash: 'pending',
        expiresAt: new Date(),
        device,
      });
      const pair = await issueMobilePair(tx, session.id, randomUUID());
      await repo.rotateSessionToken(tx, session.id, pair.accessTokenHash, pair.accessExpiresAt);
      return pairBody(pair);
    });
    await repo.touchLastAccess(db, result.user.id);
    return { ok: true, tokens: body } as const;
  }

  /** Rotation per family; presenting a used refresh token revokes the whole session. */
  async function refresh(rawToken: unknown) {
    if (typeof rawToken !== 'string' || !rawToken) return { ok: false } as const;
    const stored = await repo.findRefreshToken(db, hash(rawToken));
    if (!stored) return { ok: false } as const;
    if (stored.usedAt || stored.expiresAt <= new Date()) {
      if (stored.usedAt) await repo.deleteSession(db, stored.sessionId);
      return { ok: false } as const;
    }
    return db.transaction(async (tx) => {
      if (!(await repo.markRefreshTokenUsed(tx, stored.id))) {
        await repo.deleteSession(tx, stored.sessionId);
        return { ok: false } as const;
      }
      const owner = await repo.findUserBySessionId(tx, stored.sessionId);
      if (!owner || owner.status !== 'active') return { ok: false } as const;
      const pair = await issueMobilePair(tx, stored.sessionId, stored.familyId);
      await repo.rotateSessionToken(
        tx,
        stored.sessionId,
        pair.accessTokenHash,
        pair.accessExpiresAt,
      );
      return { ok: true, tokens: pairBody(pair) } as const;
    });
  }

  /** Marks the welcome as seen (only the first time) and returns the updated user. */
  async function dismissWelcome(userId: string) {
    await repo.dismissWelcome(db, userId);
    const user = await repo.findUserById(db, userId);
    return user ? toPublicUser(user) : null;
  }

  return {
    register,
    login,
    adminLogin,
    changePassword,
    changeUsername,
    dismissWelcome,
    logout,
    resolveSession,
    renewWebSession,
    issueTokens,
    refresh,
    toPublicUser,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
