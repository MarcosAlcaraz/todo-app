import { dueBucket, formatDue, type TaskDto, type TaskViewKind } from '@todo/shared';

export interface ViewSection {
  key: string;
  title: string | null;
  data: TaskDto[];
}

/**
 * Sections of a cross-list view: Today splits overdue from today, Upcoming has one section per day
 * (labelled like the rows: Tomorrow, weekday…), Assigned to me has one section per list (titled
 * with `listName`), Completed is a single untitled section.
 */
export function viewSections(
  kind: TaskViewKind,
  tasks: readonly TaskDto[],
  today: string,
  words: { overdue: string; today: string; tomorrow: string },
  language: string,
  listName: (listId: string) => string = () => '',
): ViewSection[] {
  const sections: ViewSection[] = [];
  for (const task of tasks) {
    let key = 'all';
    let title: string | null = null;
    if (kind === 'today') {
      const overdue = dueBucket(task.dueDate, today) === 'overdue';
      key = overdue ? 'overdue' : 'today';
      title = overdue ? words.overdue : words.today;
    } else if (kind === 'upcoming' && task.dueDate) {
      key = task.dueDate;
      title = formatDue(task.dueDate, null, today, language, words);
    } else if (kind === 'assigned') {
      key = task.listId;
      title = listName(task.listId) || null;
    }
    const section = sections.find((s) => s.key === key);
    if (section) section.data.push(task);
    else sections.push({ key, title, data: [task] });
  }
  return sections;
}
