import {
  ADMIN_USERS_DEFAULT_PAGE_SIZE,
  ADMIN_USERS_MAX_PAGE_SIZE,
  type AdminUser,
  type AdminUserPage,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import type { FieldCipher } from '../../lib/crypto.js';
import {
  emailColumns,
  emailTaken,
  isEmailConflict,
  parseEmail,
  readEmail,
  type EmailIndex,
} from '../sharing/email.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';
import * as authRepo from '../auth/repository.js';
import { normalizeUsername } from '../auth/service.js';
import * as repo from './repository.js';

export const TEMP_PASSWORD_HOURS = 72;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AdminFailure =
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'cannot_target_self' }
  | { ok: false; code: 'last_admin' }
  | { ok: false; code: 'confirmation_mismatch' }
  | { ok: false; code: 'email_taken' }
  | { ok: false; code: 'invalid_input'; detail: string };

export const toAdminUser = (user: authRepo.UserRow, cipher: FieldCipher): AdminUser => ({
  id: user.id,
  username: user.username,
  role: user.role,
  status: user.status,
  createdAt: user.createdAt.toISOString(),
  lastAccessAt: user.lastAccessAt ? user.lastAccessAt.toISOString() : null,
  email: readEmail(cipher, user),
});

/** Positive integer from a query value; `fallback` when absent, `null` when malformed. */
function intParam(raw: unknown, fallback: number): number | null {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^\d{1,9}$/.test(raw)) return null;
  return Number(raw);
}

export function createAdminService({
  db,
  cipher,
  emailIndex,
}: {
  db: Database;
  cipher: FieldCipher;
  emailIndex: EmailIndex;
}) {
  const dto = (user: authRepo.UserRow) => toAdminUser(user, cipher);
  /** Loads the target, refusing the caller's own account when `blockSelf` is set. */
  async function target(actorId: string, id: string, blockSelf = true) {
    const user = UUID.test(id) ? await authRepo.findUserById(db, id) : undefined;
    if (!user) return { ok: false, code: 'not_found' } as const;
    if (blockSelf && user.id === actorId) return { ok: false, code: 'cannot_target_self' } as const;
    return { ok: true, user } as const;
  }

  async function list(query: { page?: unknown; pageSize?: unknown; q?: unknown }) {
    const page = intParam(query.page, 1);
    const pageSize = intParam(query.pageSize, ADMIN_USERS_DEFAULT_PAGE_SIZE);
    if (page === null || page < 1) {
      return {
        ok: false,
        code: 'invalid_input',
        detail: 'page must be a positive integer',
      } as const;
    }
    if (pageSize === null || pageSize < 1 || pageSize > ADMIN_USERS_MAX_PAGE_SIZE) {
      return {
        ok: false,
        code: 'invalid_input',
        detail: `pageSize must be between 1 and ${ADMIN_USERS_MAX_PAGE_SIZE}`,
      } as const;
    }
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 64) : '';
    const { rows, total } = await repo.listUsers(db, {
      q,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    const body: AdminUserPage = { items: rows.map(dto), page, pageSize, total };
    return { ok: true, page: body } as const;
  }

  /** The new password is returned to the caller once and never stored or logged in clear. */
  async function resetPassword(actorId: string, id: string) {
    const found = await target(actorId, id);
    if (!found.ok) return found;
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    await db.transaction(async (tx) => {
      await authRepo.setPassword(tx, found.user.id, {
        passwordHash,
        mustChange: true,
        tempExpiresAt: new Date(Date.now() + TEMP_PASSWORD_HOURS * 60 * 60 * 1000),
      });
      await authRepo.deleteSessionsOfUser(tx, found.user.id);
    });
    return { ok: true, temporaryPassword } as const;
  }

  /** Refuses to leave the system without an active admin (A-019). */
  async function lastAdminGuard(tx: authRepo.Executor, user: authRepo.UserRow) {
    if (user.role !== 'admin' || user.status !== 'active') return false;
    return (await repo.countOtherActiveAdmins(tx, user.id)) === 0;
  }

  async function setStatus(actorId: string, id: string, status: 'active' | 'disabled') {
    const found = await target(actorId, id, status === 'disabled');
    if (!found.ok) return found;
    return db.transaction(async (tx) => {
      if (status === 'disabled' && (await lastAdminGuard(tx, found.user))) {
        return { ok: false, code: 'last_admin' } as const;
      }
      const user = (await repo.setStatus(tx, found.user.id, status))!;
      if (status === 'disabled') await authRepo.deleteSessionsOfUser(tx, user.id);
      return { ok: true, user: dto(user) } as const;
    });
  }

  async function remove(actorId: string, id: string, confirmUsername: unknown) {
    const found = await target(actorId, id);
    if (!found.ok) return found;
    if (normalizeUsername(confirmUsername) !== found.user.username) {
      return { ok: false, code: 'confirmation_mismatch' } as const;
    }
    return db.transaction(async (tx) => {
      if (await lastAdminGuard(tx, found.user)) return { ok: false, code: 'last_admin' } as const;
      await repo.deleteUser(tx, found.user);
      return { ok: true } as const;
    });
  }

  async function setRole(actorId: string, id: string, role: unknown) {
    if (role !== 'user' && role !== 'admin') {
      return {
        ok: false,
        code: 'invalid_input',
        detail: 'role must be "user" or "admin"',
      } as const;
    }
    const found = await target(actorId, id);
    if (!found.ok) return found;
    return db.transaction(async (tx) => {
      if (role === 'user' && (await lastAdminGuard(tx, found.user))) {
        return { ok: false, code: 'last_admin' } as const;
      }
      const user = (await repo.setRole(tx, found.user.id, role))!;
      return { ok: true, user: dto(user) } as const;
    });
  }

  /** Sets or clears the email of any account (shared-lists). */
  async function setEmail(id: string, raw: unknown) {
    const found = await target('', id, false);
    if (!found.ok) return found;
    const parsed = parseEmail(raw);
    if (!parsed.ok) return { ok: false, code: 'invalid_input', detail: parsed.detail } as const;
    const columns = emailColumns(cipher, emailIndex, id, parsed.email);
    if (columns.emailHash && (await emailTaken(db, columns.emailHash, id))) {
      return { ok: false, code: 'email_taken' } as const;
    }
    try {
      await repo.setEmail(db, id, columns);
    } catch (error) {
      if (!isEmailConflict(error)) throw error;
      return { ok: false, code: 'email_taken' } as const;
    }
    const user = await authRepo.findUserById(db, id);
    return { ok: true, user: dto(user!) } as const;
  }

  /** Shared lists and people affected by deleting the account. */
  async function sharing(id: string) {
    const found = await target('', id, false);
    if (!found.ok) return found;
    return { ok: true, impact: await repo.sharingImpact(db, id) } as const;
  }

  return { list, resetPassword, setStatus, remove, setRole, setEmail, sharing };
}

export type AdminService = ReturnType<typeof createAdminService>;
