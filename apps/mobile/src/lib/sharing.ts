import type { ListDto, ListMemberDto } from '@todo/shared';

/**
 * People a task of the list can be assigned to: accepted ones (owner included) whose username or
 * email contains the query, case ignored. A blank query lists them all.
 */
export function assignable(members: readonly ListMemberDto[], query: string): ListMemberDto[] {
  const q = query.trim().toLowerCase();
  return members.filter(
    (m) =>
      m.status === 'accepted' &&
      (!q || m.username.toLowerCase().includes(q) || (m.email ?? '').toLowerCase().includes(q)),
  );
}

/** A list somebody else is in: shown with 👥 and refreshed while open. */
export const isShared = (list: Pick<ListDto, 'memberCount' | 'role'>) =>
  list.memberCount > 0 || list.role === 'member';

/** How often an open shared list reloads to show the others' changes. */
export const SHARED_REFRESH_MS = 30_000;
/** How often the lists screen looks for new invitations while open. */
export const INVITATIONS_REFRESH_MS = 60_000;
