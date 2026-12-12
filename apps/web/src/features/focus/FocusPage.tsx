import {
  DEFAULT_FOCUS_MINUTES,
  endsAt,
  FOCUS_PRESETS,
  focusedMinutes,
  formatClock,
  isOver,
  isRunning,
  localIsoDate,
  newTimer,
  next,
  parseTimer,
  pause,
  remainingMs,
  reset,
  start,
  type FocusStats,
  type FocusTimer,
  type TaskDto,
} from '@todo/shared';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/client';

const STORAGE_KEY = 'todo.focus';
const LENGTH_KEY = 'todo.focus.minutes';

function loadTimer(): FocusTimer | null {
  try {
    return parseTimer(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

function loadLength(): number {
  const stored = Number(localStorage.getItem(LENGTH_KEY));
  return FOCUS_PRESETS.includes(stored) ? stored : DEFAULT_FOCUS_MINUTES;
}

/** Tells the user a phase ended, with a system notification when allowed (the tab may be hidden). */
async function notify(title: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, { tag: 'focus' });
    else new Notification(title);
  } catch {
    // Notifications are a nicety here.
  }
}

/** Focus timer: rounds of focus and breaks, optionally on a task; finished rounds are logged. */
export function FocusPage() {
  const { t } = useTranslation();
  const id = useId();
  const [params] = useSearchParams();
  const [length, setLength] = useState(loadLength);
  const [timer, setTimer] = useState<FocusTimer>(() => {
    const stored = loadTimer() ?? newTimer(loadLength());
    // A task in the link takes over an idle timer.
    const wanted = params.get('task');
    return wanted && !isRunning(stored) && stored.elapsedMs === 0
      ? { ...stored, taskId: wanted }
      : stored;
  });
  const [now, setNow] = useState(() => Date.now());
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [stats, setStats] = useState<FocusStats | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  const loadStats = useCallback(() => {
    api.focus.stats(localIsoDate()).then(setStats, () => setMessage(t('focus.loadError')));
  }, [t]);

  useEffect(() => {
    let active = true;
    loadStats();
    // Candidates: today's tasks, plus the one asked for in the link.
    api.views
      .get('today', { today: localIsoDate() })
      .then(async (today) => {
        const wanted = params.get('task');
        if (wanted && !today.some((x) => x.id === wanted)) {
          const task = await api.tasks.get(wanted).catch(() => null);
          if (task) today = [task, ...today];
        }
        if (active) setTasks(today);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loadStats, params]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
  }, [timer]);

  const logFocus = useCallback(
    async (minutes: number, taskId: string | null) => {
      if (minutes < 1) return;
      try {
        await api.focus.log({ minutes, day: localIsoDate(), taskId });
        loadStats();
      } catch {
        setMessage(t('focus.saveError'));
      }
    },
    [loadStats, t],
  );

  // Ticks while running; at the end of a phase: log a focus round, announce it and wait at the next.
  useEffect(() => {
    if (!isRunning(timer)) return;
    const tick = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (!isOver(timer, at)) return;
      const key = `${timer.phase}:${timer.runningSince}:${timer.rounds}`;
      if (handled.current === key) return;
      handled.current = key;
      if (timer.phase === 'focus') void logFocus(focusedMinutes(timer, at), timer.taskId);
      void notify(timer.phase === 'focus' ? t('focus.focusOver') : t('focus.breakOver'));
      setTimer(next(timer, at, length));
    }, 250);
    return () => clearInterval(tick);
  }, [timer, length, logFocus, t]);

  const left = remainingMs(timer, now);
  useEffect(() => {
    const previous = document.title;
    if (isRunning(timer))
      document.title = `${formatClock(left)} · ${t(`focus.phase.${timer.phase}`)}`;
    return () => {
      document.title = previous;
    };
  }, [timer, left, t]);

  function chooseLength(minutes: number) {
    setLength(minutes);
    localStorage.setItem(LENGTH_KEY, String(minutes));
    setTimer((current) =>
      current.phase === 'focus' && !isRunning(current) && current.elapsedMs === 0
        ? { ...current, minutes }
        : current,
    );
  }

  function toggle() {
    const at = Date.now();
    setNow(at);
    if (isRunning(timer)) {
      setTimer(pause(timer, at));
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    setTimer(start(timer, at));
  }

  /** Stops now: the focus time so far counts, and the next phase waits. */
  function finish() {
    const at = Date.now();
    if (timer.phase === 'focus') void logFocus(focusedMinutes(timer, at), timer.taskId);
    setTimer(next(timer, at, length));
    setNow(at);
  }

  const running = isRunning(timer);
  const started = running || timer.elapsedMs > 0;
  const current = tasks.find((x) => x.id === timer.taskId);
  const maxDay = Math.max(1, ...(stats?.days.map((d) => d.minutes) ?? [0]));

  return (
    <section className="focus-page" aria-labelledby={`${id}-title`}>
      <Link to="/">{t('tagsPage.back')}</Link>
      <h2 id={`${id}-title`}>{t('focus.title')}</h2>

      <div className={`focus-clock focus-${timer.phase}`}>
        <p className="focus-phase">{t(`focus.phase.${timer.phase}`)}</p>
        <p className="focus-time" role="timer" aria-live="off">
          {formatClock(left)}
        </p>
        {endsAt(timer, now) !== null && (
          <p className="hint">
            {t('focus.endsAt', {
              time: new Date(endsAt(timer, now)!).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
            })}
          </p>
        )}
        <p className="hint">{t('focus.rounds', { count: timer.rounds })}</p>
      </div>

      <div className="focus-actions">
        <button type="button" className="focus-main" onClick={toggle}>
          {running ? t('focus.pause') : started ? t('focus.resume') : t('focus.start')}
        </button>
        {started && (
          <button type="button" onClick={finish}>
            {timer.phase === 'focus' ? t('focus.finish') : t('focus.skipBreak')}
          </button>
        )}
        {started && (
          <button type="button" onClick={() => setTimer(reset(timer))}>
            {t('focus.reset')}
          </button>
        )}
      </div>

      <div className="reminder-offsets" role="group" aria-label={t('focus.length')}>
        {FOCUS_PRESETS.map((m) => (
          <button key={m} type="button" aria-pressed={length === m} onClick={() => chooseLength(m)}>
            {t('focus.minutes', { count: m })}
          </button>
        ))}
      </div>

      <label htmlFor={`${id}-task`}>{t('focus.task')}</label>
      <select
        id={`${id}-task`}
        value={timer.taskId ?? ''}
        onChange={(e) => setTimer({ ...timer, taskId: e.target.value || null })}
      >
        <option value="">{t('focus.noTask')}</option>
        {tasks.map((task) => (
          <option key={task.id} value={task.id}>
            {task.title}
          </option>
        ))}
      </select>
      {current && timer.phase === 'focus' && running && (
        <p className="hint">{t('focus.workingOn', { title: current.title })}</p>
      )}

      {stats && (
        <div className="focus-stats">
          <h3>{t('focus.statsTitle')}</h3>
          <p>{t('focus.today', { minutes: stats.today.minutes, count: stats.today.sessions })}</p>
          <ul className="focus-days" aria-label={t('focus.week')}>
            {stats.days.map((d) => (
              <li key={d.day} title={`${d.day}: ${d.minutes} min`}>
                <span className="focus-bar" style={{ height: `${(d.minutes / maxDay) * 100}%` }} />
                <span className="focus-day">{d.day.slice(8)}</span>
                <span className="sr-only">
                  {d.day}: {d.minutes} min
                </span>
              </li>
            ))}
          </ul>
          {stats.tasks.length > 0 && (
            <>
              <h4>{t('focus.topTasks')}</h4>
              <ul>
                {stats.tasks.map((x) => (
                  <li key={x.taskId}>
                    {x.title} — {x.minutes} min
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
