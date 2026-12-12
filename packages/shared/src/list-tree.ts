import type { ListDto } from './index.js';

export interface ListNode {
  list: ListDto;
  /** Sub-lists (one level), in list order. */
  children: ListDto[];
}

export interface ListTree {
  /** Top-level active lists with their active sub-lists. */
  active: ListNode[];
  /** Archived lists (flat), in list order. */
  archived: ListDto[];
}

const byPosition = (a: ListDto, b: ListDto) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/**
 * Arranges lists for a sidebar: active top-level lists with their sub-lists indented below, and the
 * archived ones apart. A sub-list whose parent is missing or archived shows at the top level.
 */
export function listTree(lists: readonly ListDto[]): ListTree {
  const sorted = [...lists].sort(byPosition);
  const active = sorted.filter((l) => !l.archived);
  const roots = new Map(active.filter((l) => l.parentId === null).map((l) => [l.id, l]));
  const nodes = new Map<string, ListNode>();
  for (const list of active) {
    if (list.parentId === null || !roots.has(list.parentId)) {
      nodes.set(list.id, { list, children: [] });
    }
  }
  for (const list of active) {
    if (list.parentId !== null && roots.has(list.parentId))
      nodes.get(list.parentId)!.children.push(list);
  }
  // The inbox goes first.
  const active2 = [...nodes.values()].sort((a, b) => Number(b.list.inbox) - Number(a.list.inbox));
  return { active: active2, archived: sorted.filter((l) => l.archived) };
}

/** Lists that `list` may be moved into: active top-level lists other than itself (none if it has children). */
export function parentCandidates(list: ListDto, lists: readonly ListDto[]): ListDto[] {
  if (lists.some((l) => l.parentId === list.id)) return [];
  if (list.inbox) return [];
  return [...lists]
    .sort(byPosition)
    .filter((l) => l.id !== list.id && l.parentId === null && !l.archived && !l.inbox);
}

/** Share of completed tasks, 0..1 (0 for an empty list). */
export const progressOf = (list: Pick<ListDto, 'taskCount' | 'doneCount'>) =>
  list.taskCount === 0 ? 0 : list.doneCount / list.taskCount;
