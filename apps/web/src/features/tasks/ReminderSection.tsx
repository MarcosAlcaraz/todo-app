import type { TaskDto } from '@todo/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { ensurePushSubscription } from '../reminders/push';

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO instant to the `YYYY-MM-DDTHH:mm` local value a datetime-local input takes. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Reminder of the open task: set, replace or remove it (D-006, one per task). */
export function ReminderSection({
  task,
  onChange,
}: {
  task: TaskDto;
  onChange: (task: TaskDto) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(task.reminder ? toLocalInput(task.reminder.remindAt) : '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const at = new Date(value);
    if (!value || Number.isNaN(at.getTime())) return;
    setMessage(null);
    setBusy(true);
    try {
      const updated = await api.reminders.set(task.id, {
        remindAt: at.toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      onChange(updated);
    } catch {
      setMessage(t('reminders.saveError'));
      setBusy(false);
      return;
    }
    // The reminder is already saved: a push problem only warns, it never rolls back.
    const outcome = await ensurePushSubscription();
    if (outcome === 'denied' || outcome === 'unsupported') setMessage(t('reminders.pushDenied'));
    else if (outcome === 'error') setMessage(t('reminders.pushError'));
    setBusy(false);
  }

  async function remove() {
    setMessage(null);
    try {
      await api.reminders.remove(task.id);
      setValue('');
      onChange({ ...task, reminder: null });
    } catch {
      setMessage(t('reminders.saveError'));
    }
  }

  return (
    <form aria-label={t('reminders.section')} onSubmit={(e) => void save(e)}>
      <h3>{t('reminders.section')}</h3>
      <label>
        {t('reminders.when')}
        <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="submit" disabled={busy || !value}>
        {t('reminders.save')}
      </button>
      {task.reminder && (
        <button type="button" onClick={() => void remove()}>
          {t('reminders.remove')}
        </button>
      )}
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
