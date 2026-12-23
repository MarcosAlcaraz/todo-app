import { randomUUID } from 'node:crypto';
import {
  LIST_NAME_MAX,
  TAG_COLORS,
  LIST_VIEW_MODES,
  MAX_LISTS,
  type ListDto,
  type ListViewMode,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { isUuid } from '../../lib/http.js';
import { positionAfter } from '../../lib/position.js';
import * as repo from './repository.js';

export const INITIAL_LIST_NAME = 'Tareas';

export type ListFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'quota_exceeded' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'data_unreadable'; table: string; column: string; rowId: string };

/** Trims and validates a list name; returns the clean name or a problem description. */
export function parseListName(raw: unknown): { name: string } | { problem: string } {
  if (typeof raw !== 'string') return { problem: 'name is required' };
  const name = raw.trim();
  if (name.length < 1 || name.length > LIST_NAME_MAX) {
    return { problem: `name must be 1-${LIST_NAME_MAX} characters` };
  }
  return { name };
}

/** Inserts a list at the end of the user's lists; shared by the API and `registerUser`. */
export async function appendList(
  executor: repo.Executor,
  cipher: FieldCipher,
  userId: string,
  name: string,
  options: { inbox?: boolean } = {},
) {
  const id = randomUUID();
  const position = positionAfter(await repo.lastListPosition(executor, userId));
  return repo.insertList(executor, {
    id,
    userId,
    nameEnc: cipher.encrypt(name, 'lists', 'name', id),
    position,
    ...(options.inbox && { inbox: true }),
  });
}

export function createListService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.ListRow & Partial<repo.ListWithCounts>): ListDto => ({
    id: row.id,
    name: cipher.decrypt(row.nameEnc, 'lists', 'name', row.id),
    viewMode: row.viewMode,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    color: row.color,
    archived: row.archivedAt !== null,
    parentId: row.parentId,
    reusable: row.reusable,
    inbox: row.inbox,
    taskCount: row.taskCount ?? 0,
    doneCount: row.doneCount ?? 0,
    role: row.role ?? 'owner',
    memberCount: row.memberCount ?? 0,
    ownerName: row.ownerName ?? null,
  });

  const unreadable = (row: repo.ListRow): ListFailure => ({
    ok: false,
    code: 'data_unreadable',
    table: 'lists',
    column: 'name',
    rowId: row.id,
  });

  const safeDto = (row: repo.ListRow) => {
    try {
      return toDto(row);
    } catch (error) {
      if (error instanceof DecryptionError) return undefined;
      throw error;
    }
  };

  /** Collections omit rows that cannot be decrypted; `onUnreadable` lets the caller log them. */
  async function list(userId: string, onUnreadable: (rowId: string) => void) {
    await repo.ensureInbox(db, userId);
    const dtos: ListDto[] = [];
    for (const row of await repo.listsOf(db, userId)) {
      const dto = safeDto(row);
      if (dto) dtos.push(dto);
      else onUnreadable(row.id);
    }
    return dtos;
  }

  async function get(userId: string, id: string) {
    const row = await repo.findList(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const satisfies ListFailure;
    const dto = safeDto(row);
    if (!dto) return unreadable(row);
    return { ok: true, list: dto } as const;
  }

  async function create(userId: string, rawName: unknown) {
    const parsed = parseListName(rawName);
    if ('problem' in parsed) {
      return { ok: false, code: 'invalid_input', detail: parsed.problem } as const;
    }
    if ((await repo.countLists(db, userId)) >= MAX_LISTS) {
      return { ok: false, code: 'quota_exceeded' } as const;
    }
    const row = await appendList(db, cipher, userId, parsed.name);
    return { ok: true, list: toDto(row) } as const;
  }

  const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

  /**
   * Changes any of `name`, `viewMode`, `color`, `archived`, `parentId`, `reusable` (at least one).
   * Sub-lists have one level: a parent has no parent, a child has no children. Archiving a parent
   * archives its children; restoring a child of an archived parent moves it to the top level.
   */
  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateList>[3] = {};
    if ('name' in input) {
      const parsed = parseListName(input.name);
      if ('problem' in parsed) return invalid(parsed.problem);
      set.nameEnc = cipher.encrypt(parsed.name, 'lists', 'name', id);
    }
    if ('viewMode' in input) {
      if (!LIST_VIEW_MODES.includes(input.viewMode as ListViewMode)) {
        return invalid(`viewMode must be one of ${LIST_VIEW_MODES.join(', ')}`);
      }
      set.viewMode = input.viewMode as ListViewMode;
    }
    if ('color' in input) {
      const color = typeof input.color === 'string' ? input.color.toLowerCase() : input.color;
      if (color !== null && !(TAG_COLORS as readonly string[]).includes(color as string)) {
        return invalid('color must be a palette color or null');
      }
      set.color = color as string | null;
    }
    if ('reusable' in input) {
      if (typeof input.reusable !== 'boolean') return invalid('reusable must be a boolean');
      set.reusable = input.reusable;
    }
    if ('archived' in input && typeof input.archived !== 'boolean') {
      return invalid('archived must be a boolean');
    }
    if ('parentId' in input && input.parentId !== null && typeof input.parentId !== 'string') {
      return invalid('parentId must be a list id or null');
    }
    if (Object.keys(set).length === 0 && !('archived' in input) && !('parentId' in input)) {
      return invalid('nothing to change');
    }

    return db.transaction(async (tx) => {
      const current = await repo.findList(tx, userId, id);
      if (!current) return { ok: false, code: 'not_found' } as const;

      // shared-lists: a member only archives the list in their own sidebar; the rest is the owner's.
      if (current.role === 'member') {
        if (Object.keys(set).length > 0 || 'parentId' in input || !('archived' in input)) {
          return { ok: false, code: 'not_found' } as const;
        }
        await repo.setMemberArchived(tx, userId, id, input.archived ? new Date() : null);
        return { ok: true, list: toDto((await repo.findList(tx, userId, id))!) } as const;
      }

      if (current.inbox && (input.archived === true || (input.parentId ?? null) !== null)) {
        return invalid('the inbox cannot be archived or nested');
      }
      if ('parentId' in input) {
        const parentId = input.parentId as string | null;
        if (parentId !== null) {
          if (!isUuid(parentId)) return { ok: false, code: 'not_found' } as const;
          if (parentId === id) return invalid('a list cannot contain itself');
          const parent = await repo.findList(tx, userId, parentId);
          if (!parent || parent.role !== 'owner') return { ok: false, code: 'not_found' } as const;
          if (parent.parentId !== null) return invalid('sub-lists have one level');
          if (parent.inbox) return invalid('the inbox cannot contain lists');
          if (parent.archivedAt !== null) return invalid('the parent list is archived');
          if (await repo.hasChildren(tx, userId, id))
            return invalid('a list with sub-lists cannot be nested');
        }
        set.parentId = parentId;
      }
      if ('archived' in input) {
        const archived = input.archived as boolean;
        const archivedAt = archived ? (current.archivedAt ?? new Date()) : null;
        set.archivedAt = archivedAt;
        await repo.setChildrenArchived(tx, userId, id, archivedAt);
        if (!archived && current.parentId && !('parentId' in input)) {
          const parent = await repo.findList(tx, userId, current.parentId);
          if (parent?.archivedAt) set.parentId = null;
        }
      }
      await repo.updateList(tx, userId, id, set);
      const row = await repo.findList(tx, userId, id);
      return { ok: true, list: toDto(row!) } as const;
    });
  }

  /** Reopens every task and subtask of a list (reusable lists). */
  async function reset(userId: string, id: string) {
    return db.transaction(async (tx) => {
      if ((await repo.findList(tx, userId, id))?.role !== 'owner') {
        return { ok: false, code: 'not_found' } as const;
      }
      await repo.reopenAll(tx, id);
      return { ok: true, list: toDto((await repo.findList(tx, userId, id))!) } as const;
    });
  }

  async function remove(userId: string, id: string) {
    const current = await repo.findList(db, userId, id);
    if (current?.role !== 'owner') return { ok: false, code: 'not_found' } as const;
    if (current.inbox) return invalid('the inbox cannot be deleted');
    return (await repo.deleteList(db, userId, id))
      ? ({ ok: true } as const)
      : ({ ok: false, code: 'not_found' } as const);
  }

  return { list, get, create, update, remove, reset };
}

export type ListService = ReturnType<typeof createListService>;
