import {
  RECURRENCE_UNITS,
  weekdayNames,
  type Recurrence,
  type RecurrenceUnit,
  dueBucket,
  formatDue,
  localIsoDate,
  PRIORITIES,
  type Priority,
  type TaskDto,
  type UpdateTaskRequest,
} from '@todo/shared';
import { useId, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';

/** Short label of a floating date in the UI language (Today, Tomorrow, weekday or date). */
export function formatDueLabel(
  t: TFunction,
  language: string,
  dueDate: string,
  dueTime: string | null,
  today = localIsoDate(),
): string {
  return formatDue(dueDate, dueTime, today, language, {
    today: t('schedule.today'),
    tomorrow: t('schedule.tomorrow'),
  });
}

/** «Every 2 weeks (Mon, Thu)», «Every month»… */
export function formatRecurrence(t: TFunction, language: string, rule: Recurrence): string {
  const base = t(`repeat.every.${rule.unit}`, { count: rule.interval });
  if (rule.unit !== 'week' || rule.weekdays.length === 0) return base;
  const names = weekdayNames(language);
  return `${base} (${rule.weekdays.map((d) => names[d - 1]).join(', ')})`;
}

/** Chips of a task row: date (red when overdue), start, someday and priority. */
export function ScheduleChips({ task }: { task: TaskDto }) {
  const { t, i18n } = useTranslation();
  const today = localIsoDate();
  const overdue = !task.completed && dueBucket(task.dueDate, today) === 'overdue';
  return (
    <>
      {task.priority > 0 && (
        <span className={`task-priority p${task.priority}`}>
          {t(`schedule.priorityShort.${task.priority}`)}
        </span>
      )}
      {task.dueDate && (
        <span
          className={overdue ? 'task-due overdue' : 'task-due'}
          aria-label={t(overdue ? 'schedule.overdueLabel' : 'schedule.dueLabel', {
            when: formatDueLabel(t, i18n.language, task.dueDate, task.dueTime, today),
          })}
        >
          📅 {formatDueLabel(t, i18n.language, task.dueDate, task.dueTime, today)}
        </span>
      )}
      {task.startDate && task.startDate > today && (
        <span className="task-start">
          {t('schedule.startsOn', {
            when: formatDueLabel(t, i18n.language, task.startDate, null, today),
          })}
        </span>
      )}
      {task.someday && <span className="task-someday">{t('schedule.someday')}</span>}
      {task.recurrence && (
        <span className="task-repeat">
          🔁 {formatRecurrence(t, i18n.language, task.recurrence)}
        </span>
      )}
    </>
  );
}

/** Date, time, start, someday and priority of a task; each change is saved at once. */
export function ScheduleSection({
  task,
  onChange,
}: {
  task: TaskDto;
  onChange: (task: TaskDto) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [error, setError] = useState(false);

  async function save(changes: UpdateTaskRequest) {
    try {
      onChange(await api.tasks.update(task.id, changes));
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <fieldset className="task-schedule">
      <legend>{t('schedule.title')}</legend>
      <label htmlFor={`${id}-date`}>{t('schedule.date')}</label>
      <input
        id={`${id}-date`}
        type="date"
        value={task.dueDate ?? ''}
        onChange={(e) => void save({ dueDate: e.target.value || null })}
      />
      <label htmlFor={`${id}-time`}>{t('schedule.time')}</label>
      <input
        id={`${id}-time`}
        type="time"
        value={task.dueTime ?? ''}
        disabled={!task.dueDate}
        onChange={(e) => void save({ dueTime: e.target.value || null })}
      />
      <label htmlFor={`${id}-start`}>{t('schedule.start')}</label>
      <input
        id={`${id}-start`}
        type="date"
        value={task.startDate ?? ''}
        onChange={(e) => void save({ startDate: e.target.value || null })}
      />
      <label htmlFor={`${id}-priority`}>{t('schedule.priority')}</label>
      <select
        id={`${id}-priority`}
        value={task.priority}
        onChange={(e) => void save({ priority: Number(e.target.value) as Priority })}
      >
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {t(`schedule.priorities.${p}`)}
          </option>
        ))}
      </select>
      <RepeatEditor task={task} onSave={(recurrence) => void save({ recurrence })} />
      <label className="task-someday-toggle">
        <input
          type="checkbox"
          checked={task.someday}
          onChange={(e) => void save({ someday: e.target.checked })}
        />{' '}
        {t('schedule.someday')}
      </label>
      {error && <p role="alert">{t('tasks.actionError')}</p>}
    </fieldset>
  );
}

/** Repeat rule: unit, every how many, and weekdays for weekly rules. Needs a date. */
function RepeatEditor({
  task,
  onSave,
}: {
  task: TaskDto;
  onSave: (rule: Recurrence | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const rule = task.recurrence;
  const names = weekdayNames(i18n.language);
  const change = (patch: Partial<Recurrence>) => rule && onSave({ ...rule, ...patch });
  return (
    <>
      <label htmlFor={`${id}-unit`}>{t('repeat.label')}</label>
      <select
        id={`${id}-unit`}
        value={rule?.unit ?? ''}
        disabled={!task.dueDate}
        title={task.dueDate ? undefined : t('repeat.needsDate')}
        onChange={(e) =>
          onSave(
            e.target.value
              ? {
                  unit: e.target.value as RecurrenceUnit,
                  interval: rule?.interval ?? 1,
                  weekdays: [],
                }
              : null,
          )
        }
      >
        <option value="">{t('repeat.never')}</option>
        {RECURRENCE_UNITS.map((u) => (
          <option key={u} value={u}>
            {t(`repeat.unit.${u}`)}
          </option>
        ))}
      </select>
      {rule && (
        <>
          <label htmlFor={`${id}-interval`}>{t('repeat.interval')}</label>
          <input
            id={`${id}-interval`}
            type="number"
            min={1}
            max={365}
            value={rule.interval}
            onChange={(e) => {
              const interval = Number(e.target.value);
              if (Number.isInteger(interval) && interval >= 1 && interval <= 365)
                change({ interval });
            }}
          />
        </>
      )}
      {rule?.unit === 'week' && (
        <fieldset className="weekday-picker">
          <legend>{t('repeat.weekdays')}</legend>
          {names.map((name, i) => {
            const day = i + 1;
            const on = rule.weekdays.includes(day);
            return (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    change({
                      weekdays: on
                        ? rule.weekdays.filter((d) => d !== day)
                        : [...rule.weekdays, day].sort((a, b) => a - b),
                    })
                  }
                />
                {name}
              </label>
            );
          })}
        </fieldset>
      )}
    </>
  );
}
