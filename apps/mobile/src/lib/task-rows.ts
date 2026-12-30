import {
  dropTarget,
  LEVEL_STEP,
  type DropRow,
  type DropTarget,
  type SubtaskDto,
  type TaskDto,
} from '@todo/shared';
import { byPosition } from './tasks';

/** A row of the list screen: a task, or a subtask under its task. */
export type ListItem =
  | { kind: 'task'; id: string; task: TaskDto }
  | { kind: 'subtask'; id: string; subtask: SubtaskDto; task: TaskDto };

export const taskItem = (task: TaskDto): ListItem => ({ kind: 'task', id: task.id, task });

/** Every task followed by its subtasks, in order. */
export function withSubtasks(
  tasks: readonly TaskDto[],
  subtasks: readonly SubtaskDto[],
): ListItem[] {
  const byTask = new Map<string, SubtaskDto[]>();
  for (const subtask of [...subtasks].sort(byPosition)) {
    const own = byTask.get(subtask.taskId);
    if (own) own.push(subtask);
    else byTask.set(subtask.taskId, [subtask]);
  }
  return tasks.flatMap((task) => [
    taskItem(task),
    ...(byTask.get(task.id) ?? []).map((subtask): ListItem => ({
      kind: 'subtask',
      id: subtask.id,
      subtask,
      task,
    })),
  ]);
}

export const dropRows = (items: readonly ListItem[]): DropRow[] =>
  items.map((item) => ({ id: item.id, parentId: item.kind === 'subtask' ? item.task.id : null }));

export interface RowBox {
  id: string;
  top: number;
  bottom: number;
}

/** The row at height `y`, or the nearest one when `y` falls in a gap or outside the list. */
export function rowAt(boxes: readonly RowBox[], y: number): string | null {
  let best: string | null = null;
  let distance = Infinity;
  for (const box of boxes) {
    const away = Math.max(box.top - y, y - box.bottom, 0);
    if (away < distance) {
      best = box.id;
      distance = away;
    }
  }
  return best;
}

/** Distance to an edge of the list at which it starts to scroll by itself. */
export const EDGE = 72;
/** Fastest automatic scroll, in points per step. */
export const EDGE_SPEED = 14;
const EDGE_SLOP = 8;

/**
 * How much the list scrolls per step with the row at `y`: faster the closer to the edge, and only
 * towards where it was `moved`, so lifting a row that is already near an edge scrolls nothing.
 */
export function edgeScroll(y: number, top: number, bottom: number, moved: number): number {
  const up = Math.min(1, (top + EDGE - y) / EDGE);
  const down = Math.min(1, (y - (bottom - EDGE)) / EDGE);
  if (up > 0 && moved < -EDGE_SLOP) return -Math.ceil(up * EDGE_SPEED);
  if (down > 0 && moved > EDGE_SLOP) return Math.ceil(down * EDGE_SPEED);
  return 0;
}

export const ROW_STEPS = ['up', 'down', 'nest', 'promote'] as const;
export type RowStep = (typeof ROW_STEPS)[number];

/** Where a row goes with one step, without dragging (screen readers); null when it cannot. */
export function stepTarget(rows: DropRow[], id: string, step: RowStep): DropTarget | null {
  const from = rows.findIndex((r) => r.id === id);
  const row = rows[from];
  if (!row) return null;
  const isTask = row.parentId === null;
  if (step === 'nest') return isTask ? dropTarget(rows, id, id, LEVEL_STEP) : null;
  if (step === 'promote') return isTask ? null : dropTarget(rows, id, id, -LEVEL_STEP);
  // A task jumps over whole tasks; a subtask, over one row.
  const counts = (r: DropRow) => !isTask || r.parentId === null;
  const over =
    step === 'up' ? rows.slice(0, from).findLast(counts) : rows.slice(from + 1).find(counts);
  const target = over ? dropTarget(rows, id, over.id, 0) : null;
  // Up and down never change the level: that has its own steps.
  return target && (target.level === 'task') === isTask ? target : null;
}
