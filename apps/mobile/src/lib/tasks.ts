import type { TaskDto } from '@todo/shared';

export const byPosition = (a: { position: string }, b: { position: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/** Pending tasks in list order and completed ones (also in list order, like the web). */
export function splitTasks(tasks: readonly TaskDto[]) {
  const sorted = [...tasks].sort(byPosition);
  return {
    pending: sorted.filter((task) => !task.completed),
    completed: sorted.filter((task) => task.completed),
  };
}

/** Replaces the item with the same id (or drops it when `next` is null). */
export function replaceById<T extends { id: string }>(
  items: readonly T[],
  itemId: string,
  next: T | null,
) {
  return items.flatMap((item) => (item.id === itemId ? (next ? [next] : []) : [item]));
}
