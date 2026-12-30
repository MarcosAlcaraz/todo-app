import { Button, cx, ProgressBar, SegmentedControl, Select } from '@ds/ui';
import { shortTitle, type ListDto, type TaskDto } from '@todo/shared';
import { Target } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { byPosition, mergeById } from '../tasks/order';
import { useUndo } from '../tasks/UndoToast';
import { useTaskModal } from '../tasks/useTaskModal';

type View = 'all' | 'goals';

interface SessionTasksProps {
  id: string;
  goals: string[];
  initialView: View;
  onToggleGoal: (taskId: string) => void;
}

/**
 * Tasks under the timer: pick a list and mark tasks as goals of the session, or see only the goals
 * («Goals only») with more emphasis. Completing works as in a list (with undo); a title opens the task
 * detail modal.
 */
export function SessionTasks({ id, goals, initialView, onToggleGoal }: SessionTasksProps) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>(initialView);
  const [lists, setLists] = useState<ListDto[]>([]);
  const [chosenList, setListId] = useState<string | null>(null);
  // Tasks of the lists looked at plus the goals, by id.
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const requested = useRef(new Set<string>());
  const { offer, toast } = useUndo();
  const onError = () => setMessage(t('tasks.actionError'));
  const detail = useTaskModal({ tasks, setTasks, lists, offer, onError });

  const open = lists.filter((l) => !l.archived);
  const listId = chosenList ?? (open.find((l) => l.inbox) ?? open[0])?.id ?? null;

  useEffect(() => {
    let active = true;
    api.lists
      .list()
      .then((r) => active && setLists(r))
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    if (!listId) return;
    let active = true;
    api.tasks
      .list(listId)
      .then((r) => active && setTasks((prev) => mergeById(prev, r)))
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [listId, t]);

  // Goals from other lists are fetched one by one, once.
  useEffect(() => {
    const missing = goals.filter(
      (g) => !requested.current.has(g) && !tasks?.some((x) => x.id === g),
    );
    if (missing.length === 0) return;
    for (const g of missing) requested.current.add(g);
    void Promise.all(missing.map((g) => api.tasks.get(g).catch(() => null))).then((found) => {
      const ok = found.filter((x): x is TaskDto => x !== null);
      if (ok.length > 0) setTasks((prev) => mergeById(prev, ok));
    });
  }, [goals, tasks]);

  const byId = new Map((tasks ?? []).map((x) => [x.id, x]));
  const goalTasks = goals.map((g) => byId.get(g)).filter((x): x is TaskDto => x !== undefined);
  const done = goalTasks.filter((x) => x.completed).length;
  const total = goals.length;

  async function setCompleted(task: TaskDto, completed: boolean) {
    setMessage(null);
    try {
      const saved = await api.tasks.update(task.id, { completed });
      setTasks((prev) => mergeById(prev, [saved]));
      return true;
    } catch {
      onError();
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

  const shown =
    view === 'goals'
      ? goalTasks
      : (tasks ?? []).filter((x) => x.listId === listId && !x.completed).sort(byPosition);

  return (
    <section id={id} className="session-tasks" aria-label={t('pomodoro.tasksTitle')}>
      <div className="session-tasks__head">
        <h3 className="session-tasks__title">{t('pomodoro.tasksTitle')}</h3>
        <p className="session-tasks__count">{t('pomodoro.goalsDone', { done, total })}</p>
      </div>
      <ProgressBar
        value={total === 0 ? 0 : (done / total) * 100}
        label={t('pomodoro.goalsProgress')}
      />
      <SegmentedControl
        block
        aria-label={t('pomodoro.view')}
        value={view}
        onChange={setView}
        options={[
          { value: 'all', label: t('pomodoro.viewAll') },
          { value: 'goals', label: t('pomodoro.viewGoals') },
        ]}
      />
      {view === 'all' && open.length > 0 && (
        <Select
          label={t('pomodoro.list')}
          value={listId ?? ''}
          onChange={(e) => setListId(e.target.value)}
          options={open.map((l) => ({ value: l.id, label: l.name }))}
        />
      )}
      {message && <p role="alert">{message}</p>}
      {shown.length === 0 ? (
        tasks && (
          <p className="session-tasks__empty">
            {view === 'goals' ? t('pomodoro.noGoals') : t('pomodoro.noTasks')}
          </p>
        )
      ) : (
        <ul
          className={cx('session-tasks__list', view === 'goals' && 'session-tasks__list--goals')}
          aria-label={view === 'goals' ? t('pomodoro.viewGoals') : t('pomodoro.viewAll')}
        >
          {shown.map((task) => {
            const goal = goals.includes(task.id);
            return (
              <li
                key={task.id}
                className={cx(
                  'session-task',
                  goal && 'session-task--goal',
                  task.completed && 'session-task--done',
                )}
              >
                <input
                  type="checkbox"
                  checked={task.completed}
                  aria-label={t('tasks.complete', { title: task.title })}
                  onChange={() => void toggle(task)}
                />
                <button
                  type="button"
                  className="session-task__title"
                  aria-label={t('tasks.edit', { title: task.title })}
                  aria-haspopup="dialog"
                  onClick={() => detail.open(task.id)}
                >
                  {task.title}
                </button>
                <Button
                  variant={goal ? 'tinted' : 'plain'}
                  size="lg"
                  iconOnly
                  aria-pressed={goal}
                  aria-label={t(goal ? 'pomodoro.goalRemove' : 'pomodoro.goalAdd', {
                    title: task.title,
                  })}
                  title={t('pomodoro.goal')}
                  icon={<Target strokeWidth={2.25} />}
                  onClick={() => onToggleGoal(task.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
      {detail.modal}
      {toast}
    </section>
  );
}
