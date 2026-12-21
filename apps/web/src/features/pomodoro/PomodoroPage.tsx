import { Button, Card, ListItem, ListSection, Stepper } from '@ds/ui';
import {
  advance,
  finishPomodoro,
  formatClock,
  localIsoDate,
  MAX_BREAK_MINUTES,
  MAX_FOCUS_MINUTES,
  MAX_SESSIONS,
  MIN_SESSIONS,
  pausePomodoro,
  progress,
  remainingMs,
  restartSession,
  setPlan,
  splitMinutes,
  startPomodoro,
  status,
  toggleGoal,
  validatePlan,
  type FocusStats,
  type PomodoroPlan,
  type PomodoroState,
} from '@todo/shared';
import { Minus, Pause, Play, Plus, RotateCcw, Square } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { PomodoroRing } from './PomodoroRing';
import { SessionTasks } from './SessionTasks';
import { loadPomodoro, savePlan, savePomodoro } from './storage';
import './PomodoroPage.css';

/** Tells the user a phase began, with a system notification when allowed (the tab may be hidden). */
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

/** Keys typed in a control (or inside the task modal) are theirs, not the timer's. */
const ownsSpace = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest('input, textarea, select, button, a, [role="dialog"]') !== null);

/**
 * Pomodoro (change pomodoro): n focus sessions with breaks between them on a ring, a plan that is
 * remembered, session goals picked from the lists, and the focus minutes logged as before.
 */
export function PomodoroPage() {
  const { t } = useTranslation();
  const id = useId();
  const [params] = useSearchParams();
  const linkedTask = params.get('task');
  const [state, setState] = useState<PomodoroState>(() => {
    const stored = loadPomodoro();
    // A task in the link becomes a goal of a Pomodoro that has not started.
    return linkedTask && status(stored) === 'idle' && !stored.goalTaskIds.includes(linkedTask)
      ? toggleGoal(stored, linkedTask)
      : stored;
  });
  const [now, setNow] = useState(() => Date.now());
  const [stats, setStats] = useState<FocusStats | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tasksOpen, setTasksOpen] = useState(Boolean(linkedTask));
  const handled = useRef(new Set<string>());

  const current = status(state);
  const running = current === 'running';
  const underway = running || current === 'paused';
  const valid = validatePlan(state.plan);
  // A session logs its minutes on its goal when there is exactly one (as «Focus on this task» did).
  const goalId = state.goalTaskIds.length === 1 ? state.goalTaskIds[0]! : null;

  const loadStats = useCallback(() => {
    api.focus.stats(localIsoDate()).then(setStats, () => setMessage(t('focus.loadError')));
  }, [t]);

  useEffect(() => loadStats(), [loadStats]);

  useEffect(() => savePomodoro(state), [state]);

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

  // Ticks while running; when a phase ends the next one starts by itself (several, after a nap).
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      const at = Date.now();
      setNow(at);
      const step = advance(state, at);
      if (step.began.length === 0) return;
      const key = `${state.session}:${state.timer.phase}:${state.timer.runningSince}`;
      if (handled.current.has(key)) return;
      handled.current.add(key);
      for (const minutes of step.focusMinutes) void logFocus(minutes, goalId);
      const last = step.began[step.began.length - 1]!;
      void notify(
        last.phase === 'finished'
          ? t('pomodoro.notice.finished')
          : t(`pomodoro.notice.${last.phase}`, { session: last.session }),
      );
      setState(step.state);
    }, 250);
    return () => clearInterval(tick);
  }, [state, running, logFocus, goalId, t]);

  // A finished Pomodoro (also one ended early) shows 00:00, like its empty ring.
  const left = state.finished ? 0 : remainingMs(state.timer, now);
  const phaseName = state.finished ? t('pomodoro.finished') : t(`focus.phase.${state.timer.phase}`);

  useEffect(() => {
    if (!running) return;
    const previous = document.title;
    document.title = `${formatClock(left)} · ${phaseName}`;
    return () => {
      document.title = previous;
    };
  }, [running, left, phaseName]);

  const primary = useCallback(() => {
    const at = Date.now();
    setNow(at);
    if (status(state) === 'running') {
      setState(pausePomodoro(state, at));
      return;
    }
    if (!validatePlan(state.plan)) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    setState(startPomodoro(state, at));
  }, [state]);

  // Space starts or pauses, unless a control has the focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (ownsSpace(e.target)) return;
      e.preventDefault();
      primary();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [primary]);

  function end() {
    const at = Date.now();
    const result = finishPomodoro(state, at);
    void logFocus(result.focusMinutes, goalId);
    setNow(at);
    setState(result.state);
  }

  function changePlan(plan: PomodoroPlan) {
    if (validatePlan(plan)) savePlan(plan);
    setState((s) => setPlan(s, plan));
  }

  const primaryLabel = running
    ? t('pomodoro.pause')
    : current === 'paused'
      ? t('pomodoro.resume')
      : t('pomodoro.start');
  const { hours, minutes } = splitMinutes(state.plan.focusMinutes);
  const maxDay = Math.max(1, ...(stats?.days.map((d) => d.minutes) ?? [0]));
  const panelId = `${id}-tasks`;

  return (
    <section className="pomodoro" aria-labelledby={`${id}-title`}>
      <header className="pomodoro__header">
        <Link to="/" className="pomodoro__back">
          {t('tagsPage.back')}
        </Link>
        <h2 id={`${id}-title`} className="pomodoro__title">
          {t('focus.title')}
        </h2>
      </header>

      <PomodoroRing
        progress={progress(state, now)}
        active={underway}
        label={t('pomodoro.ringLabel')}
        valueText={`${formatClock(left)} · ${phaseName}`}
      >
        <p className="pomodoro__clock" role="timer" aria-live="off">
          {formatClock(left)}
        </p>
        <p className="pomodoro__phase">{phaseName}</p>
        {!state.finished && (
          <p className="pomodoro__session">
            {t('pomodoro.sessionOf', { session: state.session, total: state.plan.sessions })}
          </p>
        )}
      </PomodoroRing>

      {state.finished && <p className="pomodoro__hint">{t('pomodoro.finishedHint')}</p>}

      <div className="pomodoro__controls">
        {/* One filled button per state: Start, Pause or Resume. */}
        <Button
          size="xl"
          className="pomodoro__primary"
          icon={running ? <Pause strokeWidth={2.25} /> : <Play strokeWidth={2.25} />}
          disabled={!valid && !underway}
          title={t('pomodoro.spaceHint')}
          onClick={primary}
        >
          {primaryLabel}
        </Button>
        {underway && (
          <div className="pomodoro__secondary">
            <Button
              variant="gray"
              size="lg"
              icon={<RotateCcw strokeWidth={2.25} />}
              onClick={() => setState(restartSession(state))}
            >
              {t('pomodoro.restartSession')}
            </Button>
            <Button variant="gray" size="lg" icon={<Square strokeWidth={2.25} />} onClick={end}>
              {t('pomodoro.end')}
            </Button>
          </div>
        )}
      </div>

      <Button
        variant="gray"
        size="lg"
        iconOnly
        className="pomodoro__toggle"
        aria-expanded={tasksOpen}
        aria-controls={panelId}
        aria-label={tasksOpen ? t('pomodoro.hideTasks') : t('pomodoro.showTasks')}
        icon={tasksOpen ? <Minus strokeWidth={2.5} /> : <Plus strokeWidth={2.5} />}
        onClick={() => setTasksOpen((v) => !v)}
      />
      {tasksOpen && (
        <SessionTasks
          id={panelId}
          goals={state.goalTaskIds}
          initialView={linkedTask ? 'goals' : 'all'}
          onToggleGoal={(taskId) => setState((s) => toggleGoal(s, taskId))}
        />
      )}

      <fieldset
        className="pomodoro__settings"
        disabled={underway}
        aria-label={t('pomodoro.settings')}
      >
        <ListSection
          header={t('pomodoro.settings')}
          footer={
            underway ? t('pomodoro.settingsLocked') : !valid ? t('pomodoro.invalidPlan') : undefined
          }
        >
          <ListItem
            title={t('pomodoro.hours')}
            accessory={
              <Stepper
                label={t('pomodoro.hours')}
                value={hours}
                min={0}
                max={MAX_FOCUS_MINUTES / 60}
                onChange={(h) =>
                  changePlan({
                    ...state.plan,
                    focusMinutes: Math.min(MAX_FOCUS_MINUTES, h * 60 + minutes),
                  })
                }
              />
            }
          />
          <ListItem
            title={t('pomodoro.minutes')}
            accessory={
              <Stepper
                label={t('pomodoro.minutes')}
                value={minutes}
                min={0}
                max={hours * 60 >= MAX_FOCUS_MINUTES ? 0 : 59}
                onChange={(m) => changePlan({ ...state.plan, focusMinutes: hours * 60 + m })}
              />
            }
          />
          <ListItem
            title={t('pomodoro.sessions')}
            accessory={
              <Stepper
                label={t('pomodoro.sessions')}
                value={state.plan.sessions}
                min={MIN_SESSIONS}
                max={MAX_SESSIONS}
                onChange={(sessions) => changePlan({ ...state.plan, sessions })}
              />
            }
          />
          <ListItem
            title={t('pomodoro.breakMinutes')}
            subtitle={state.plan.breakMinutes === 0 ? t('pomodoro.noBreak') : undefined}
            accessory={
              <Stepper
                label={t('pomodoro.breakMinutes')}
                value={state.plan.breakMinutes}
                min={0}
                max={MAX_BREAK_MINUTES}
                onChange={(breakMinutes) => changePlan({ ...state.plan, breakMinutes })}
              />
            }
          />
        </ListSection>
      </fieldset>

      {stats && (
        <Card variant="elevated" title={t('focus.statsTitle')} className="pomodoro__stats">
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
              <ul className="pomodoro__top">
                {stats.tasks.map((x) => (
                  <li key={x.taskId}>
                    {x.title} — {x.minutes} min
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
