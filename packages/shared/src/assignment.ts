import type { AssigneeDto, TaskDto } from './index.js';

/** Tasks shown in a shared list: all, those of nobody, or those of one person (user id). */
export type AssigneeFilter = 'all' | 'none' | (string & {});

export const matchesAssignee = (task: Pick<TaskDto, 'assignee'>, filter: AssigneeFilter) =>
  filter === 'all' || (filter === 'none' ? task.assignee === null : task.assignee?.id === filter);

/** People other than me with tasks assigned in the list, by name. */
export function otherAssignees(
  tasks: readonly Pick<TaskDto, 'assignee'>[],
  myId: string | undefined,
): AssigneeDto[] {
  const people = new Map<string, AssigneeDto>();
  for (const { assignee } of tasks) {
    if (assignee && assignee.id !== myId) people.set(assignee.id, assignee);
  }
  return [...people.values()].sort((a, b) => a.username.localeCompare(b.username));
}

/** The filter that applies: a person without tasks here any more gives way to all of them. */
export const activeAssigneeFilter = (
  chosen: AssigneeFilter,
  others: readonly AssigneeDto[],
  myId: string | undefined,
): AssigneeFilter =>
  chosen === 'all' || chosen === 'none' || chosen === myId || others.some((p) => p.id === chosen)
    ? chosen
    : 'all';
