import { randomUUID } from 'node:crypto';
import {
  LIST_NAME_MAX,
  LIST_VIEW_MODES,
  MAX_LISTS,
  type ListDto,
  type ListViewMode,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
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
) {
  const id = randomUUID();
  const position = positionAfter(await repo.lastListPosition(executor, userId));
  return repo.insertList(executor, {
    id,
    userId,
    nameEnc: cipher.encrypt(name, 'lists', 'name', id),
    position,
  });
}

export function createListService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.ListRow): ListDto => ({
    id: row.id,
    name: cipher.decrypt(row.nameEnc, 'lists', 'name', row.id),
    viewMode: row.viewMode,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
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

  /** Renames and/or changes the view mode; at least one of `name`, `viewMode` is required. */
  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateList>[3] = {};
    if ('name' in input) {
      const parsed = parseListName(input.name);
      if ('problem' in parsed) {
        return { ok: false, code: 'invalid_input', detail: parsed.problem } as const;
      }
      set.nameEnc = cipher.encrypt(parsed.name, 'lists', 'name', id);
    }
    if ('viewMode' in input) {
      if (!LIST_VIEW_MODES.includes(input.viewMode as ListViewMode)) {
        return {
          ok: false,
          code: 'invalid_input',
          detail: `viewMode must be one of ${LIST_VIEW_MODES.join(', ')}`,
        } as const;
      }
      set.viewMode = input.viewMode as ListViewMode;
    }
    if (!Object.keys(set).length) {
      return { ok: false, code: 'invalid_input', detail: 'name or viewMode is required' } as const;
    }
    const row = await repo.updateList(db, userId, id, set);
    if (!row) return { ok: false, code: 'not_found' } as const;
    return { ok: true, list: toDto(row) } as const;
  }

  async function remove(userId: string, id: string) {
    return (await repo.deleteList(db, userId, id))
      ? ({ ok: true } as const)
      : ({ ok: false, code: 'not_found' } as const);
  }

  return { list, get, create, update, remove };
}

export type ListService = ReturnType<typeof createListService>;
