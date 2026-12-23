/**
 * Shared lists (shared-lists): the owner invites someone of the server by exact email or username;
 * the invitation stays pending (no access) until that person accepts it. Members can leave; the
 * owner can remove anyone or cancel an invitation. Losing access drops the person's reminders, tags
 * and assignments in the list (`pruneListAccess`).
 */
import {
  MAX_INVITATIONS_PER_HOUR,
  MAX_LIST_MEMBERS,
  isEmail,
  type InvitationDto,
  type ListMemberDto,
} from '@todo/shared';
import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { listMembers, lists, users } from '../../db/schema.js';
import { listRole, pruneListAccess } from '../../lib/access.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { positionAfter } from '../../lib/position.js';
import { normalizeUsername } from '../auth/service.js';
import { readEmail, type EmailIndex } from './email.js';

export type SharingFailure =
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'user_not_found' }
  | { ok: false; code: 'already_member' }
  | { ok: false; code: 'cannot_invite_self' }
  | { ok: false; code: 'inbox_not_shareable' }
  | { ok: false; code: 'members_limit' }
  | { ok: false; code: 'rate_limited' }
  | { ok: false; code: 'invalid_input'; detail: string };

const fail = <C extends SharingFailure['code']>(code: C) => ({ ok: false, code }) as const;

export function createSharingService({
  db,
  cipher,
  emailIndex,
  now = () => new Date(),
}: {
  db: Database;
  cipher: FieldCipher;
  emailIndex: EmailIndex;
  now?: () => Date;
}) {
  /** Active, non-admin account matching an exact email or username. */
  async function findPerson(identifier: string) {
    const byEmail = identifier.includes('@');
    if (byEmail && !isEmail(identifier)) return undefined;
    const username = byEmail ? null : normalizeUsername(identifier);
    if (!byEmail && !username) return undefined;
    const [row] = await db
      .select({ id: users.id, username: users.username, emailEnc: users.emailEnc })
      .from(users)
      .where(
        and(
          byEmail ? eq(users.emailHash, emailIndex(identifier)) : eq(users.username, username!),
          eq(users.status, 'active'),
          eq(users.role, 'user'),
        ),
      )
      .limit(1);
    return row;
  }

  /** Owner first, then accepted members; pending invitations only for the owner. */
  async function members(userId: string, listId: string) {
    const role = await listRole(db, userId, listId);
    if (!role) return fail('not_found');
    const [owner] = await db
      .select({ id: users.id, username: users.username, emailEnc: users.emailEnc })
      .from(lists)
      .innerJoin(users, eq(users.id, lists.userId))
      .where(eq(lists.id, listId));
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        emailEnc: users.emailEnc,
        acceptedAt: listMembers.acceptedAt,
      })
      .from(listMembers)
      .innerJoin(users, eq(users.id, listMembers.userId))
      .where(
        and(
          eq(listMembers.listId, listId),
          role === 'owner' ? undefined : isNotNull(listMembers.acceptedAt),
        ),
      )
      .orderBy(sql`${listMembers.acceptedAt} IS NULL`, users.username);
    const out: ListMemberDto[] = [
      {
        userId: owner!.id,
        username: owner!.username,
        email: readEmail(cipher, owner!),
        role: 'owner',
        status: 'accepted',
      },
      ...rows.map((row) => ({
        userId: row.id,
        username: row.username,
        email: readEmail(cipher, row),
        role: 'member' as const,
        status: row.acceptedAt ? ('accepted' as const) : ('pending' as const),
      })),
    ];
    return { ok: true, members: out } as const;
  }

  async function invite(userId: string, listId: string, rawIdentifier: unknown) {
    if (typeof rawIdentifier !== 'string' || rawIdentifier.trim() === '') {
      return { ok: false, code: 'invalid_input', detail: 'identifier is required' } as const;
    }
    const identifier = rawIdentifier.trim();
    if ((await listRole(db, userId, listId)) !== 'owner') return fail('not_found');
    const [list] = await db
      .select({ inbox: lists.inbox })
      .from(lists)
      .where(eq(lists.id, listId))
      .limit(1);
    if (list?.inbox) return fail('inbox_not_shareable');
    const person = await findPerson(identifier);
    if (!person) return fail('user_not_found');
    if (person.id === userId) return fail('cannot_invite_self');

    return db.transaction(async (tx) => {
      // Serializes invitations to the same list so the member limit holds under concurrency.
      await tx.execute(sql`SELECT id FROM lists WHERE id = ${listId} FOR UPDATE`);
      const [existing] = await tx
        .select({ userId: listMembers.userId })
        .from(listMembers)
        .where(and(eq(listMembers.listId, listId), eq(listMembers.userId, person.id)))
        .limit(1);
      if (existing) return fail('already_member');
      const [count] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(listMembers)
        .where(eq(listMembers.listId, listId));
      if ((count?.n ?? 0) >= MAX_LIST_MEMBERS) return fail('members_limit');
      const hourAgo = new Date(now().getTime() - 60 * 60 * 1000);
      const [recent] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(listMembers)
        .where(and(eq(listMembers.invitedBy, userId), gt(listMembers.createdAt, hourAgo)));
      if ((recent?.n ?? 0) >= MAX_INVITATIONS_PER_HOUR) return fail('rate_limited');
      await tx.insert(listMembers).values({ listId, userId: person.id, invitedBy: userId });
      const member: ListMemberDto = {
        userId: person.id,
        username: person.username,
        email: readEmail(cipher, person),
        role: 'member',
        status: 'pending',
      };
      return { ok: true, member } as const;
    });
  }

  /** The owner removes someone (or cancels an invitation); a member removes only themselves. */
  async function remove(userId: string, listId: string, personId: string) {
    const role = await listRole(db, userId, listId);
    const pending =
      role === null &&
      personId === userId &&
      (await db
        .select({ userId: listMembers.userId })
        .from(listMembers)
        .where(and(eq(listMembers.listId, listId), eq(listMembers.userId, userId)))
        .limit(1)
        .then((rows) => rows.length > 0));
    if (!pending && role !== 'owner' && !(role === 'member' && personId === userId)) {
      return fail('not_found');
    }
    return db.transaction(async (tx) => {
      const removed = await tx
        .delete(listMembers)
        .where(and(eq(listMembers.listId, listId), eq(listMembers.userId, personId)))
        .returning({ userId: listMembers.userId });
      if (removed.length === 0) return fail('not_found');
      await pruneListAccess(tx, listId);
      return { ok: true } as const;
    });
  }

  async function invitations(userId: string) {
    const rows = await db
      .select({
        listId: lists.id,
        nameEnc: lists.nameEnc,
        createdAt: listMembers.createdAt,
        invitedBy: sql<
          string | null
        >`(SELECT u.username FROM users u WHERE u.id = ${listMembers.invitedBy})`,
      })
      .from(listMembers)
      .innerJoin(lists, eq(lists.id, listMembers.listId))
      .where(and(eq(listMembers.userId, userId), isNull(listMembers.acceptedAt)))
      .orderBy(sql`${listMembers.createdAt} DESC`);
    const out: InvitationDto[] = [];
    for (const row of rows) {
      try {
        out.push({
          listId: row.listId,
          listName: cipher.decrypt(row.nameEnc, 'lists', 'name', row.listId),
          invitedBy: row.invitedBy,
          createdAt: row.createdAt.toISOString(),
        });
      } catch (error) {
        if (!(error instanceof DecryptionError)) throw error;
      }
    }
    return out;
  }

  /** Accepting puts the list at the end of the person's sidebar. */
  async function accept(userId: string, listId: string) {
    return db.transaction(async (tx) => {
      const { rows } = await tx.execute<{ position: string | null }>(sql`
        SELECT max(p COLLATE "C") AS position FROM (
          SELECT position AS p FROM lists WHERE user_id = ${userId}
          UNION ALL
          SELECT position FROM list_members
            WHERE user_id = ${userId} AND accepted_at IS NOT NULL AND position IS NOT NULL
        ) s`);
      const updated = await tx
        .update(listMembers)
        .set({ acceptedAt: now(), position: positionAfter(rows[0]?.position) })
        .where(
          and(
            eq(listMembers.listId, listId),
            eq(listMembers.userId, userId),
            isNull(listMembers.acceptedAt),
          ),
        )
        .returning({ listId: listMembers.listId });
      return updated.length ? ({ ok: true } as const) : fail('not_found');
    });
  }

  async function decline(userId: string, listId: string) {
    const deleted = await db
      .delete(listMembers)
      .where(
        and(
          eq(listMembers.listId, listId),
          eq(listMembers.userId, userId),
          isNull(listMembers.acceptedAt),
        ),
      )
      .returning({ listId: listMembers.listId });
    return deleted.length ? ({ ok: true } as const) : fail('not_found');
  }

  return { members, invite, remove, invitations, accept, decline };
}
