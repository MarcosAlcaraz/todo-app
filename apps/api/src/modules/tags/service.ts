import { randomUUID } from 'node:crypto';
import { MAX_TAGS_PER_USER, TAG_NAME_MAX, type TagFullDto } from '@todo/shared';
import type { Database } from '../../db/client.js';
import { DecryptionError, type FieldCipher } from '../../lib/crypto.js';
import { positionAfter } from '../../lib/position.js';
import * as repo from './repository.js';

export type TagFailure =
  | { ok: false; code: 'invalid_input'; detail: string }
  | { ok: false; code: 'quota_exceeded' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'data_unreadable'; table: string; column: string; rowId: string };

type Parsed<T> = { value: T } | { problem: string };

const COLOR = /^#[0-9a-fA-F]{6}$/;

function parseName(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string') return { problem: 'name is required' };
  const name = raw.trim();
  if (name.length < 1 || name.length > TAG_NAME_MAX) {
    return { problem: `name must be 1-${TAG_NAME_MAX} characters` };
  }
  return { value: name };
}

function parseColor(raw: unknown): Parsed<string> {
  if (typeof raw !== 'string' || !COLOR.test(raw)) {
    return { problem: 'color must be #RRGGBB' };
  }
  return { value: raw.toLowerCase() };
}

const invalid = (detail: string) => ({ ok: false, code: 'invalid_input', detail }) as const;

export function createTagService({ db, cipher }: { db: Database; cipher: FieldCipher }) {
  const toDto = (row: repo.TagRow & { taskCount?: number }): TagFullDto => ({
    id: row.id,
    name: cipher.decrypt(row.nameEnc, 'tags', 'name', row.id),
    color: row.color,
    createdAt: row.createdAt.toISOString(),
    position: row.position,
    taskCount: row.taskCount ?? 0,
  });

  const single = (row: repo.TagRow & { taskCount?: number }) => {
    try {
      return { ok: true, tag: toDto(row) } as const;
    } catch (error) {
      if (!(error instanceof DecryptionError)) throw error;
      return {
        ok: false,
        code: 'data_unreadable',
        table: 'tags',
        column: 'name',
        rowId: row.id,
      } as const satisfies TagFailure;
    }
  };

  /** Lists the user's tags; unreadable rows are omitted and reported to `onUnreadable`. */
  async function list(userId: string, onUnreadable: (rowId: string) => void) {
    const out: TagFullDto[] = [];
    for (const row of await repo.tagsOfUser(db, userId)) {
      const result = single(row);
      if (result.ok) out.push(result.tag);
      else onUnreadable(row.id);
    }
    return out;
  }

  async function create(userId: string, input: { name: unknown; color: unknown }) {
    const name = parseName(input.name);
    if ('problem' in name) return invalid(name.problem);
    const color = parseColor(input.color);
    if ('problem' in color) return invalid(color.problem);
    if ((await repo.countTags(db, userId)) >= MAX_TAGS_PER_USER) {
      return { ok: false, code: 'quota_exceeded' } as const;
    }
    const id = randomUUID();
    const row = await repo.insertTag(db, {
      id,
      userId,
      nameEnc: cipher.encrypt(name.value, 'tags', 'name', id),
      color: color.value,
      position: positionAfter(await repo.lastTagPosition(db, userId)),
    });
    return single(row);
  }

  async function update(userId: string, id: string, input: Record<string, unknown>) {
    const set: Parameters<typeof repo.updateTag>[3] = {};
    if ('name' in input) {
      const name = parseName(input.name);
      if ('problem' in name) return invalid(name.problem);
      set.nameEnc = cipher.encrypt(name.value, 'tags', 'name', id);
    }
    if ('color' in input) {
      const color = parseColor(input.color);
      if ('problem' in color) return invalid(color.problem);
      set.color = color.value;
    }
    const row = await repo.updateTag(db, userId, id, set);
    if (!row) return { ok: false, code: 'not_found' } as const;
    const withCount = (await repo.tagsOfUser(db, userId)).find((r) => r.id === id);
    return single(withCount ?? row);
  }

  async function remove(userId: string, id: string) {
    return (await repo.deleteTag(db, userId, id))
      ? ({ ok: true } as const)
      : ({ ok: false, code: 'not_found' } as const);
  }

  /** `ids` must be exactly the user's tags, each once; they get that order. */
  async function reorder(userId: string, rawIds: unknown) {
    if (!Array.isArray(rawIds) || !rawIds.every((x) => typeof x === 'string')) {
      return invalid('ids must be an array of tag ids');
    }
    const ids = rawIds as string[];
    const mine = (await repo.tagsOfUser(db, userId)).map((r) => r.id);
    if (
      new Set(ids).size !== ids.length ||
      ids.length !== mine.length ||
      !ids.every((id) => mine.includes(id))
    ) {
      return invalid('ids must list every tag exactly once');
    }
    const keys: string[] = [];
    for (let i = 0; i < ids.length; i++) keys.push(positionAfter(keys[i - 1]));
    await repo.setTagOrder(db, userId, ids, keys);
    return { ok: true, tags: await list(userId, () => undefined) } as const;
  }

  /** Tasks tagged `id` end up tagged `into` (once); `id` is deleted. */
  async function merge(userId: string, id: string, into: unknown) {
    if (typeof into !== 'string') return invalid('into is required');
    if (into === id) return invalid('cannot merge a tag into itself');
    const [from, target] = await Promise.all([
      repo.findTag(db, userId, id),
      repo.findTag(db, userId, into).catch(() => undefined),
    ]);
    if (!from || !target) return { ok: false, code: 'not_found' } as const;
    await repo.mergeTag(db, userId, id, into);
    const merged = (await repo.tagsOfUser(db, userId)).find((r) => r.id === into);
    return merged ? single(merged) : ({ ok: false, code: 'not_found' } as const);
  }

  return { list, create, update, remove, reorder, merge };
}
