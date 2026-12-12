import { dueBucket, PRIORITIES, type DueBucket, type Priority } from './dates.js';
import type { ListViewMode, TaskDto } from './index.js';

export interface TaskGroup {
  key: string;
  /** `null` for the single group of free order (no heading). */
  label: string | null;
  tasks: TaskDto[];
}

export interface GroupLabels {
  noTag: string;
  important: string;
  others: string;
  priority: Record<Priority, string>;
  due: Record<DueBucket, string>;
}

const byPosition = (a: TaskDto, b: TaskDto) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/** Earlier date first, then earlier time (no time last within a day), then list order. */
const byDue = (a: TaskDto, b: TaskDto) =>
  (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
  (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
  byPosition(a, b);

/**
 * Groups pending tasks (already in list order) the way the list is set to show them. `tag`: one
 * group per tag by name (a task with two tags is in both), «no tag» last. `star`: important, others.
 * `priority`: p1…p4 then none. `due`: overdue, today, tomorrow, next 7 days, later, no date (relative
 * to `today`). Empty groups are dropped.
 */
export function groupTasks(
  pending: readonly TaskDto[],
  mode: ListViewMode,
  labels: GroupLabels,
  today: string,
): TaskGroup[] {
  const nonEmpty = (groups: TaskGroup[]) => groups.filter((g) => g.tasks.length > 0);
  switch (mode) {
    case 'free':
      return nonEmpty([{ key: 'all', label: null, tasks: [...pending] }]);
    case 'star':
      return nonEmpty([
        { key: 'star', label: labels.important, tasks: pending.filter((x) => x.starred) },
        { key: 'other', label: labels.others, tasks: pending.filter((x) => !x.starred) },
      ]);
    case 'priority':
      return nonEmpty(
        PRIORITIES.map((p) => ({
          key: `p${p}`,
          label: labels.priority[p],
          tasks: pending.filter((x) => x.priority === p),
        })),
      );
    case 'due': {
      const buckets = new Map<DueBucket, TaskDto[]>();
      for (const task of [...pending].sort(byDue)) {
        const bucket = dueBucket(task.dueDate, today);
        buckets.set(bucket, [...(buckets.get(bucket) ?? []), task]);
      }
      return nonEmpty(
        (['overdue', 'today', 'tomorrow', 'week', 'later', 'none'] as const).map((b) => ({
          key: `due-${b}`,
          label: labels.due[b],
          tasks: buckets.get(b) ?? [],
        })),
      );
    }
    case 'tag': {
      const byTag = new Map<string, TaskGroup>();
      const untagged: TaskDto[] = [];
      for (const task of pending) {
        if (task.tags.length === 0) untagged.push(task);
        for (const tag of task.tags) {
          const group = byTag.get(tag.id) ?? { key: `tag-${tag.id}`, label: tag.name, tasks: [] };
          group.tasks.push(task);
          byTag.set(tag.id, group);
        }
      }
      const groups = [...byTag.values()].sort((a, b) =>
        (a.label ?? '').localeCompare(b.label ?? ''),
      );
      return nonEmpty([...groups, { key: 'none', label: labels.noTag, tasks: untagged }]);
    }
  }
}
