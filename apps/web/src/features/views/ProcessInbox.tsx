import { addDays, localIsoDate, PRIORITIES, type ListDto, type TaskDto } from '@todo/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { ScheduleChips } from '../tasks/ScheduleSection';

/**
 * Goes through the pending tasks of the inbox one at a time: give it a date, «someday», a priority
 * or another list, complete it, delete it or skip it.
 */
export function ProcessInbox({ inbox, lists }: { inbox: ListDto; lists: ListDto[] }) {
  const { t } = useTranslation();
  const [queue, setQueue] = useState<TaskDto[] | null>(null);
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.tasks
      .list(inbox.id)
      .then((all) => active && setQueue(all.filter((x) => !x.completed)))
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [inbox.id, t]);

  const task = queue?.[index];
  const next = () => setIndex((i) => i + 1);

  async function act(action: () => Promise<unknown>, advance = true) {
    setMessage(null);
    try {
      const result = await action();
      if (result && typeof result === 'object' && 'id' in result && queue) {
        setQueue(queue.map((x) => (x.id === (result as TaskDto).id ? (result as TaskDto) : x)));
      }
      if (advance) next();
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  if (!queue) return <div className="tasks-panel">{message && <p role="alert">{message}</p>}</div>;
  if (!task) {
    return (
      <div className="tasks-panel process-inbox">
        <h2>{t('process.title')}</h2>
        <p>{t('process.done')}</p>
        <Link to={`/lists/${inbox.id}`}>{t('process.back')}</Link>
      </div>
    );
  }
  const today = localIsoDate();
  const destinations = lists.filter((l) => l.id !== inbox.id && !l.archived);
  const update = (changes: Parameters<typeof api.tasks.update>[1], advance = true) =>
    act(() => api.tasks.update(task.id, changes), advance);

  return (
    <div className="tasks-panel process-inbox">
      <h2>{t('process.title')}</h2>
      <p className="hint">{t('process.progress', { n: index + 1, total: queue.length })}</p>
      <article className="process-card" aria-label={task.title}>
        <h3>{task.title}</h3>
        {task.notes && <p>{task.notes}</p>}
        <p>
          <ScheduleChips task={task} />
        </p>
      </article>
      <div className="process-actions" role="group" aria-label={t('process.when')}>
        <button type="button" onClick={() => void update({ dueDate: today })}>
          {t('schedule.today')}
        </button>
        <button type="button" onClick={() => void update({ dueDate: addDays(today, 1) })}>
          {t('schedule.tomorrow')}
        </button>
        <button type="button" onClick={() => void update({ dueDate: addDays(today, 7) })}>
          {t('process.nextWeek')}
        </button>
        <button type="button" onClick={() => void update({ someday: true })}>
          {t('schedule.someday')}
        </button>
      </div>
      <div className="process-actions">
        <label>
          {t('schedule.priority')}
          <select
            value={task.priority}
            onChange={(e) =>
              void update({ priority: Number(e.target.value) as TaskDto['priority'] }, false)
            }
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`schedule.priorities.${p}`)}
              </option>
            ))}
          </select>
        </label>
        {destinations.length > 0 && (
          <label>
            {t('tasks.moveTo')}
            <select
              value=""
              onChange={(e) => e.target.value && void update({ listId: e.target.value })}
            >
              <option value="" disabled />
              {destinations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="process-actions">
        <button type="button" onClick={() => void update({ completed: true })}>
          {t('process.complete')}
        </button>
        <button type="button" onClick={() => void act(() => api.tasks.remove(task.id))}>
          {t('process.delete')}
        </button>
        <button type="button" onClick={next}>
          {t('process.skip')}
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
