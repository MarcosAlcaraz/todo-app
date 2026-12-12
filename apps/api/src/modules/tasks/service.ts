import { randomUUID } from 'node:crypto';
import {
  MAX_TAGS_PER_TASK,
  MAX_TASKS_PER_LIST,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
  type TaskDto,
} from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { positionAfter, positionBetween } from '../../lib/position.js';
import { normalizeForSearch } from '../../lib/search.js';
import * as lists from '../lists/repository.js';
import * as tagsRepo from '../tags/repository.js';
import { isUuid } from '../../lib/http.js';
import * as repo from './repository.js';

export type TaskFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'quota_exceeded' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'data_unreadable'; table: string; column: string; rowId: string };

type Parsed<T> = { value: T } | { problem: string };

function parseTitle(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string') return { problem: 'title is required' };
  const title = raw.trim();
  if (title.length < 1 || title.length > TASK_TITLE_MAX) {
    return { problem: `title must be 1-${TASK_TITLE_MAX} characters` };
  }
  return { value: title };
}

/** Notes: string up to the limit, or null/empty to clear. */
function parseNotes(raw: unknown): Parsed<string | null> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw !== 'string') return { problem: 'notes must be a string' };
  if (raw.length > TASK_NOTES_MAX)
    return { problem: `notes must be at most ${TASK_NOTES_MAX} characters` };
  return { value: raw === '' ? null : raw };
}

const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

export function createTaskService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.TaskRow, tagRows: tagsRepo.TagRow[] = []): TaskDto => ({
    id: row.id,
    listId: row.listId,
    title: cipher.decrypt(row.titleEnc, 'tasks', 'title', row.id),
    notes: row.notesEnc ? cipher.decrypt(row.notesEnc, 'tasks', 'notes', row.id) : null,
    completed: row.completedAt !== null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    subtaskTotal: row.subtaskTotal,
    subtaskDone: row.subtaskDone,
    reminder:
      row.reminderRemindAt && row.reminderTimeZone && row.reminderStatus
        ? {
            remindAt: row.reminderRemindAt.toISOString(),
            timeZone: row.reminderTimeZone,
            status: row.reminderStatus,
          }
        : null,
    starred: row.starred,
    tags: tagRows.map((t) => ({
      id: t.id,
      name: cipher.decrypt(t.nameEnc, 'tags', 'name', t.id),
      color: t.color,
    })),
  });

  /** DTO of a single row, or the failure to report when it cannot be decrypted. */
  const single = (row: repo.TaskRow, tagRows: tagsRepo.TagRow[] = []) => {
    try {
      return { ok: true, task: toDto(row, tagRows) } as const;
    } catch (error) {
      if (!(error instanceof DecryptionError)) throw error;
      return {
        ok: false,
        code: 'data_unreadable',
        table: 'tasks',
        column: 'title/notes',
        rowId: row.id,
      } as const satisfies TaskFailure;
    }
  };

  /** Lists the tasks of an owned list; unreadable rows are omitted and reported to `onUnreadable`. */
  async function listTasks(
    userId: string,
    listId: string,
    onUnreadable: (rowId: string) => void,
    search: { q?: unknown; includeCompleted?: unknown } = {},
  ) {
    let needle: string | null = null;
    if (search.q !== undefined) {
      if (typeof search.q !== 'string') return invalid('q must be a string');
      const q = search.q.trim();
      if (q.length > TASK_TITLE_MAX)
        return invalid(`q must be at most ${TASK_TITLE_MAX} characters`);
      if (q) needle = normalizeForSearch(q);
    }
    if (!(await lists.findList(db, userId, listId))) {
      return { ok: false, code: 'not_found' } as const satisfies TaskFailure;
    }
    const tasks: TaskDto[] = [];
    const rows = await repo.tasksOfList(db, userId, listId, {
      pendingOnly: needle !== null && search.includeCompleted !== 'true',
    });
    if (needle !== null) {
      // Title and notes are encrypted at rest (ADR-004): decrypt here and filter in memory.
      const matches: repo.TaskRow[] = [];
      for (const row of rows) {
        try {
          const title = cipher.decrypt(row.titleEnc, 'tasks', 'title', row.id);
          const notes = row.notesEnc ? cipher.decrypt(row.notesEnc, 'tasks', 'notes', row.id) : '';
          if (
            normalizeForSearch(title).includes(needle) ||
            normalizeForSearch(notes).includes(needle)
          ) {
            matches.push(row);
          }
        } catch (error) {
          if (!(error instanceof DecryptionError)) throw error;
          onUnreadable(row.id);
        }
      }
      const tagsByTask = await tagsRepo.tagsOfTasks(
        db,
        userId,
        matches.map((r) => r.id),
      );
      for (const row of matches) {
        const result = single(row, tagsByTask.get(row.id));
        if (result.ok) tasks.push(result.task);
        else onUnreadable(row.id);
      }
      return { ok: true, tasks } as const;
    }
    // One query for the tags of every task of the list (no N+1).
    const tagsByTask = await tagsRepo.tagsOfTasks(
      db,
      userId,
      rows.map((r) => r.id),
    );
    for (const row of rows) {
      const result = single(row, tagsByTask.get(row.id));
      if (result.ok) tasks.push(result.task);
      else onUnreadable(row.id);
    }
    return { ok: true, tasks } as const;
  }

  async function create(userId: string, listId: string, input: { title: unknown; notes: unknown }) {
    const title = parseTitle(input.title);
    if ('problem' in title) return invalid(title.problem);
    const notes = parseNotes(input.notes);
    if ('problem' in notes) return invalid(notes.problem);
    if (!(await lists.findList(db, userId, listId))) {
      return { ok: false, code: 'not_found' } as const;
    }
    if ((await repo.countTasks(db, listId)) >= MAX_TASKS_PER_LIST) {
      return { ok: false, code: 'quota_exceeded' } as const;
    }
    const id = randomUUID();
    const row = await repo.insertTask(db, {
      id,
      listId,
      userId,
      titleEnc: cipher.encrypt(title.value, 'tasks', 'title', id),
      notesEnc: notes.value === null ? null : cipher.encrypt(notes.value, 'tasks', 'notes', id),
      position: positionAfter(await repo.lastTaskPosition(db, listId)),
    });
    return single(row);
  }

  /** Task with its tags, read with one extra query. */
  async function withTags(userId: string, row: repo.TaskRow) {
    const tagsByTask = await tagsRepo.tagsOfTasks(db, userId, [row.id]);
    return single(row, tagsByTask.get(row.id));
  }

  async function get(userId: string, id: string) {
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const satisfies TaskFailure;
    return withTags(userId, row);
  }

  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateTask>[3] = {};
    if ('title' in input) {
      const title = parseTitle(input.title);
      if ('problem' in title) return invalid(title.problem);
      set.titleEnc = cipher.encrypt(title.value, 'tasks', 'title', id);
    }
    if ('notes' in input) {
      const notes = parseNotes(input.notes);
      if ('problem' in notes) return invalid(notes.problem);
      set.notesEnc =
        notes.value === null ? null : cipher.encrypt(notes.value, 'tasks', 'notes', id);
    }
    if ('completed' in input) {
      if (typeof input.completed !== 'boolean') return invalid('completed must be a boolean');
      set.completedAt = input.completed ? new Date() : null;
    }
    if ('starred' in input) {
      if (typeof input.starred !== 'boolean') return invalid('starred must be a boolean');
      set.starred = input.starred;
    }
    let destListId: string | undefined;
    if ('listId' in input) {
      if (!isUuid(input.listId)) return invalid('listId must be a uuid');
      destListId = (input.listId as string).toLowerCase();
      if (!(await lists.findList(db, userId, destListId))) {
        return { ok: false, code: 'not_found' } as const;
      }
      const current = await repo.findTask(db, userId, id);
      if (!current) return { ok: false, code: 'not_found' } as const;
      if (destListId === current.listId) {
        destListId = undefined; // same list: no-op, position stays
      } else if ((await repo.countTasks(db, destListId)) >= MAX_TASKS_PER_LIST) {
        return { ok: false, code: 'quota_exceeded' } as const;
      }
    }
    // `position` only changes when moving to another list (it lands at the end of the destination);
    // completing keeps the free-order slot (AC-30.2.5).
    let row: repo.TaskRow | undefined;
    if (!Object.keys(set).length && destListId === undefined) {
      row = await repo.findTask(db, userId, id);
    } else if (set.completedAt || destListId !== undefined) {
      // AC-60.3.5: completing cancels the pending reminder in the same transaction.
      const dest = destListId;
      row = await db.transaction(async (tx) => {
        if (dest !== undefined) {
          set.listId = dest;
          set.position = positionAfter(await repo.lastTaskPosition(tx, dest));
        }
        const updated = await repo.updateTask(tx, userId, id, set);
        if (updated && set.completedAt) await repo.cancelPendingReminder(tx, id);
        return updated && (await repo.findTask(tx, userId, id));
      });
    } else {
      row = await repo.updateTask(db, userId, id, set);
    }
    if (!row) return { ok: false, code: 'not_found' } as const;
    return withTags(userId, row);
  }

  /** Replaces the tag set of a task (idempotent); foreign or missing tag or task => not_found. */
  async function setTags(userId: string, id: string, rawIds: unknown) {
    if (!Array.isArray(rawIds)) return invalid('tagIds must be an array');
    if (!rawIds.every(isUuid)) return invalid('tagIds must be uuids');
    const tagIds = [...new Set(rawIds.map((v) => (v as string).toLowerCase()))];
    if (tagIds.length > MAX_TAGS_PER_TASK) {
      return invalid(`a task takes at most ${MAX_TAGS_PER_TASK} tags`);
    }
    if (!(await repo.findTask(db, userId, id))) return { ok: false, code: 'not_found' } as const;
    const owned = await tagsRepo.ownedTagIds(db, userId, tagIds);
    if (tagIds.some((t) => !owned.has(t))) return { ok: false, code: 'not_found' } as const;
    await tagsRepo.replaceTaskTags(db, userId, id, tagIds);
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const;
    return withTags(userId, row);
  }

  /**
   * Puts a task in front of `beforeId` (null = end of the list) by rewriting only its own
   * `position`; the neighbours are read, never written.
   */
  async function move(userId: string, id: string, rawBeforeId: unknown) {
    if (rawBeforeId !== null && !isUuid(rawBeforeId)) {
      return invalid('beforeId must be a uuid or null');
    }
    const beforeId = rawBeforeId === null ? null : (rawBeforeId as string).toLowerCase();
    if (beforeId === id.toLowerCase()) return invalid('beforeId must be another task');
    const row = await repo.findTask(db, userId, id);
    if (!row) return { ok: false, code: 'not_found' } as const;
    let prev: string | null;
    let next: string | null = null;
    if (beforeId === null) {
      prev = (await repo.lastPositionExcept(db, row.listId, row.id)) ?? null;
    } else {
      const target = await repo.findTask(db, userId, beforeId);
      if (!target || target.listId !== row.listId) return { ok: false, code: 'not_found' } as const;
      next = target.position;
      prev = (await repo.positionBefore(db, row.listId, row.id, next)) ?? null;
    }
    const moved = await repo.moveTask(db, userId, row.id, positionBetween(prev, next));
    if (!moved) return { ok: false, code: 'not_found' } as const;
    return withTags(userId, moved);
  }

  async function remove(userId: string, id: string) {
    return (await repo.deleteTask(db, userId, id))
      ? ({ ok: true } as const)
      : ({ ok: false, code: 'not_found' } as const);
  }

  return { listTasks, create, get, update, setTags, move, remove };
}
