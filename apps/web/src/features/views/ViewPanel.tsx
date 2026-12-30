import {
  dueBucket,
  localIsoDate,
  UPCOMING_DAYS,
  type ListDto,
  type TaskDto,
  type TaskViewKind,
  shortTitle,
} from '@todo/shared';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { formatDueLabel, ScheduleChips } from '../tasks/ScheduleSection';
import { useUndo } from '../tasks/UndoToast';
import { useTaskModal } from '../tasks/useTaskModal';

const PAGE = 50;

interface Group {
  key: string;
  label: string;
  tasks: TaskDto[];
}

/** Today (overdue + today), Upcoming (by day) or Completed (newest first, paged) across lists. */
export function ViewPanel({ kind, lists }: { kind: TaskViewKind; lists: ListDto[] }) {
  const { t, i18n } = useTranslation();
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { offer, toast } = useUndo();
  const today = localIsoDate();
  const detail = useTaskModal({
    tasks,
    setTasks,
    lists,
    offer,
    onError: () => setMessage(t('tasks.actionError')),
  });

  const load = useCallback(
    (before?: string) =>
      api.views.get(
        kind,
        kind === 'completed'
          ? { limit: PAGE, before }
          : { today, ...(kind === 'upcoming' && { days: UPCOMING_DAYS }) },
      ),
    [kind, today],
  );

  useEffect(() => {
    // ListsPage keys this panel by view, so a new view starts from a fresh state.
    let active = true;
    load()
      .then((r) => {
        if (!active) return;
        setTasks(r);
        setMore(kind === 'completed' && r.length === PAGE);
      })
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [load, kind, t]);

  async function setCompleted(task: TaskDto, completed: boolean) {
    setMessage(null);
    try {
      const saved = await api.tasks.update(task.id, { completed });
      setTasks((prev) => (prev ?? []).map((x) => (x.id === saved.id ? saved : x)));
      // A recurring task brings its next occurrence; reload to show it.
      if (task.recurrence && kind !== 'completed') setTasks(await load());
      return true;
    } catch {
      setMessage(t('tasks.actionError'));
      return false;
    }
  }

  async function toggle(task: TaskDto) {
    const completed = !task.completed;
    if ((await setCompleted(task, completed)) && completed) {
      offer(
        t('undo.completed', { title: shortTitle(task.title) }),
        () => void setCompleted(task, false),
      );
    }
  }

  const listName = (id: string) => lists.find((l) => l.id === id)?.name ?? '';
  const groups: Group[] = [];
  for (const task of tasks ?? []) {
    let key: string;
    let label: string;
    if (kind === 'today') {
      const overdue = dueBucket(task.dueDate, today) === 'overdue';
      key = overdue ? 'overdue' : 'today';
      label = overdue ? t('schedule.groups.overdue') : t('schedule.groups.today');
    } else if (kind === 'upcoming') {
      key = task.dueDate ?? '';
      label = formatDueLabel(t, i18n.language, key, null, today);
    } else if (kind === 'assigned') {
      // shared-lists: grouped by list, so each person knows where the task lives.
      key = task.listId;
      label = listName(task.listId);
    } else {
      key = 'all';
      label = '';
    }
    const group = groups.find((g) => g.key === key);
    if (group) group.tasks.push(task);
    else groups.push({ key, label, tasks: [task] });
  }

  return (
    <div className="tasks-panel view-panel">
      <h2>{t(`views.${kind}`)}</h2>
      {message && <p role="alert">{message}</p>}
      {tasks && tasks.length === 0 && <p className="hint">{t(`views.empty.${kind}`)}</p>}
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label || t(`views.${kind}`)}>
          {group.label && <h3>{group.label}</h3>}
          <ul className="task-list">
            {group.tasks.map((task) => (
              <li key={task.id} className={task.completed ? 'task task-completed' : 'task'}>
                <input
                  type="checkbox"
                  checked={task.completed}
                  aria-label={t('tasks.complete', { title: task.title })}
                  onChange={() => void toggle(task)}
                />
                <button
                  type="button"
                  className="task-title"
                  style={task.completed ? { textDecoration: 'line-through' } : undefined}
                  aria-label={t('tasks.edit', { title: task.title })}
                  aria-haspopup="dialog"
                  onClick={() => detail.open(task.id)}
                >
                  {task.title}
                </button>
                <span className="task-list-name">{listName(task.listId)}</span>
                <ScheduleChips task={task} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {more && (
        <button
          type="button"
          onClick={() => {
            const last = tasks?.[tasks.length - 1]?.completedAt ?? undefined;
            void load(last)
              .then((page) => {
                setTasks((prev) => [...(prev ?? []), ...page]);
                setMore(page.length === PAGE);
              })
              .catch(() => setMessage(t('tasks.loadError')));
          }}
        >
          {t('views.more')}
        </button>
      )}
      {detail.modal}
      {toast}
    </div>
  );
}
