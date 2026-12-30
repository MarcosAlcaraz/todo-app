import type { TaskDto } from './index.js';

/** A row of the pending list: a task, or a subtask shown under its task (`parentId`). */
export interface DropRow {
  id: string;
  parentId: string | null;
}

/** Where a dragged row would land, and the row whose edge shows the bar. */
export type DropTarget = {
  beforeId: string | null;
  line: { rowId: string; edge: 'top' | 'bottom' };
} & ({ level: 'task' } | { level: 'subtask'; parentId: string });

/** How far sideways (px) a row is dragged to change its level. */
export const LEVEL_STEP = 32;

/**
 * Two-level drop (header-subtareas-cuenta). Up and down choose the gap: after `overId` when going
 * down, before it when going up. Sideways chooses the level: a task dragged right becomes a subtask
 * of the task above the gap; a subtask dragged left becomes a task. A task never lands between
 * the subtasks of another one: it goes after them. Null when nothing would change.
 */
export function dropTarget(
  rows: DropRow[],
  activeId: string,
  overId: string,
  offsetX: number,
): DropTarget | null {
  const from = rows.findIndex((r) => r.id === activeId);
  const over = rows.findIndex((r) => r.id === overId);
  const active = rows[from];
  if (!active || over < 0) return null;

  // The dragged row leaves, and a task takes its subtasks along.
  const stays = (r: DropRow) => r.id !== activeId && r.parentId !== activeId;
  const rest = rows.filter(stays);
  const before = (index: number) => rows.slice(0, index).filter(stays).length;
  const gap = before(over > from ? over + 1 : over);

  const above = rest[gap - 1];
  const wantsSubtask = active.parentId === null ? offsetX >= LEVEL_STEP : offsetX > -LEVEL_STEP;
  if (wantsSubtask && above) {
    const parentId = above.parentId ?? above.id;
    const next = rest[gap];
    const beforeId = next?.parentId === parentId ? next.id : null;
    if (active.parentId === parentId) {
      const old = rest[before(from)];
      if ((old?.parentId === parentId ? old.id : null) === beforeId) return null;
    }
    return {
      level: 'subtask',
      parentId,
      beforeId,
      line: { rowId: above.id, edge: 'bottom' },
    };
  }

  const taskFrom = (index: number) => {
    let at = index;
    while (rest[at]?.parentId) at++;
    return at;
  };
  const at = taskFrom(gap);
  if (active.parentId === null && at === taskFrom(before(from))) return null;
  const last = rest[at - 1];
  if (!last && !rest[0]) return null;
  return {
    level: 'task',
    beforeId: rest[at]?.id ?? null,
    line: last ? { rowId: last.id, edge: 'bottom' } : { rowId: rest[0]!.id, edge: 'top' },
  };
}

/** Data a subtask cannot keep: turning such a task into one asks first. */
export const losesDataAsSubtask = (task: TaskDto) =>
  Boolean(
    task.notes ||
    task.dueDate ||
    task.startDate ||
    task.someday ||
    task.priority ||
    task.starred ||
    task.reminder ||
    task.assignee ||
    task.tags.length > 0,
  );

const KEY_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * A key strictly between `a` and `b` (`b = null` means no upper bound), never ending in `0`.
 * Only used for the optimistic order while a move is in flight: the API's answer replaces it.
 */
function keyBetween(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? KEY_DIGITS[0]) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + keyBetween(a.slice(n), b.slice(n));
  }
  const lo = a ? KEY_DIGITS.indexOf(a[0]!) : 0;
  const hi = b !== null ? KEY_DIGITS.indexOf(b[0]!) : KEY_DIGITS.length;
  if (hi - lo > 1) return KEY_DIGITS[Math.round((lo + hi) / 2)]!;
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return KEY_DIGITS[lo]! + keyBetween(a.slice(1), null);
}

/**
 * Position of `id` once placed before `beforeId` (null = at the end), next to the same neighbours
 * the server uses. `items` is the whole list in order, completed tasks included.
 */
export function positionBefore(
  items: readonly { id: string; position: string }[],
  id: string,
  beforeId: string | null,
): string {
  const rest = items.filter((x) => x.id !== id);
  const found = beforeId === null ? -1 : rest.findIndex((x) => x.id === beforeId);
  const at = found < 0 ? rest.length : found;
  return keyBetween(rest[at - 1]?.position ?? '', rest[at]?.position ?? null);
}
