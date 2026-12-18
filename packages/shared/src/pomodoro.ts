/**
 * pomodoro: a configurable Pomodoro (n focus sessions with breaks between them) as plain data, built
 * on the focus-timer primitives. The web keeps it in localStorage, so it survives reloads and a tab
 * that slept through several phases catches up exactly.
 */

import {
  focusedMinutes,
  MAX_FOCUS_MINUTES,
  newTimer,
  parseTimer,
  pause,
  remainingMs,
  reset,
  start,
  type FocusTimer,
} from './focus.js';

export const MIN_SESSIONS = 1;
export const MAX_SESSIONS = 12;
export const MAX_BREAK_MINUTES = 60;

export interface PomodoroPlan {
  /** Length of each focus session, 1–480 minutes (up to 8 hours). */
  focusMinutes: number;
  /** Number of focus sessions, 1–12. */
  sessions: number;
  /** Break between sessions, 0–60 minutes; 0 = no break. */
  breakMinutes: number;
}

export const DEFAULT_PLAN: PomodoroPlan = { focusMinutes: 25, sessions: 4, breakMinutes: 5 };

const intIn = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

export function validatePlan(plan: PomodoroPlan): boolean {
  return (
    intIn(plan.focusMinutes, 1, MAX_FOCUS_MINUTES) &&
    intIn(plan.sessions, MIN_SESSIONS, MAX_SESSIONS) &&
    intIn(plan.breakMinutes, 0, MAX_BREAK_MINUTES)
  );
}

/** Revives a stored plan; anything malformed or out of range gives null. */
export function parsePlan(value: unknown): PomodoroPlan | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const plan = {
    focusMinutes: v.focusMinutes,
    sessions: v.sessions,
    breakMinutes: v.breakMinutes,
  } as PomodoroPlan;
  return validatePlan(plan) ? plan : null;
}

/** Whole hours and the minutes left over, for the hours + minutes pickers. */
export const splitMinutes = (total: number) => ({
  hours: Math.floor(total / 60),
  minutes: total % 60,
});

export interface PomodoroState {
  plan: PomodoroPlan;
  /** Current phase (focus or break), as a focus-timer. */
  timer: FocusTimer;
  /** Focus session in course, 1…plan.sessions (a break belongs to the session before it). */
  session: number;
  /** Tasks chosen as goals of this Pomodoro. */
  goalTaskIds: string[];
  /** The last session ended (or the user ended the Pomodoro). */
  finished: boolean;
}

export type PomodoroStatus = 'idle' | 'running' | 'paused' | 'finished';

export function newPomodoro(
  plan: PomodoroPlan = DEFAULT_PLAN,
  goalTaskIds: string[] = [],
): PomodoroState {
  return { plan, timer: newTimer(plan.focusMinutes), session: 1, goalTaskIds, finished: false };
}

/** idle = stopped at the start of a phase (the plan may change); paused = stopped mid-phase. */
export function status(state: PomodoroState): PomodoroStatus {
  if (state.finished) return 'finished';
  if (state.timer.runningSince !== null) return 'running';
  return state.timer.elapsedMs > 0 ? 'paused' : 'idle';
}

/** Starts or resumes the current phase; a finished Pomodoro starts over with the same plan and goals. */
export function startPomodoro(state: PomodoroState, now: number): PomodoroState {
  if (!validatePlan(state.plan)) return state;
  const from = state.finished ? newPomodoro(state.plan, state.goalTaskIds) : state;
  return { ...from, timer: start(from.timer, now) };
}

export function pausePomodoro(state: PomodoroState, now: number): PomodoroState {
  return { ...state, timer: pause(state.timer, now) };
}

/** «Restart session»: the current phase back to its full length, stopped. */
export function restartSession(state: PomodoroState): PomodoroState {
  return state.finished ? state : { ...state, timer: reset(state.timer) };
}

/** A new plan only applies while idle: the Pomodoro starts again from session 1, goals kept. */
export function setPlan(state: PomodoroState, plan: PomodoroPlan): PomodoroState {
  if (status(state) === 'running' || status(state) === 'paused') return state;
  return newPomodoro(plan, state.goalTaskIds);
}

export interface Advanced {
  state: PomodoroState;
  /** Minutes of each focus session that ended in this step, to log (one entry per session). */
  focusMinutes: number[];
  /** Phases that began in this step (for notices), in order; `finished` when the Pomodoro ended. */
  began: ({ phase: 'focus' | 'break'; session: number } | { phase: 'finished' })[];
}

/**
 * Moves a running Pomodoro past every phase that already ended: each next phase starts, already
 * running, at the exact instant the previous one ended (so a sleeping tab loses no time). Order:
 * focus 1, break, focus 2, …, focus n (no break after the last one nor when `breakMinutes` is 0).
 */
export function advance(state: PomodoroState, now: number): Advanced {
  const out: Advanced = { state, focusMinutes: [], began: [] };
  let s = state;
  while (!s.finished && s.timer.runningSince !== null && remainingMs(s.timer, now) === 0) {
    const endedAt = s.timer.runningSince + s.timer.minutes * 60_000 - s.timer.elapsedMs;
    const running = (phase: 'focus' | 'break', minutes: number): FocusTimer => ({
      ...s.timer,
      phase,
      minutes,
      runningSince: endedAt,
      elapsedMs: 0,
    });
    if (s.timer.phase === 'focus') {
      out.focusMinutes.push(s.timer.minutes);
      const rounds = s.timer.rounds + 1;
      if (s.session >= s.plan.sessions) {
        s = {
          ...s,
          timer: { ...s.timer, runningSince: null, elapsedMs: s.timer.minutes * 60_000, rounds },
          finished: true,
        };
        out.began.push({ phase: 'finished' });
      } else if (s.plan.breakMinutes > 0) {
        s = { ...s, timer: { ...running('break', s.plan.breakMinutes), rounds } };
        out.began.push({ phase: 'break', session: s.session });
      } else {
        s = {
          ...s,
          session: s.session + 1,
          timer: { ...running('focus', s.plan.focusMinutes), rounds },
        };
        out.began.push({ phase: 'focus', session: s.session });
      }
    } else {
      s = { ...s, session: s.session + 1, timer: running('focus', s.plan.focusMinutes) };
      out.began.push({ phase: 'focus', session: s.session });
    }
  }
  out.state = s;
  return out;
}

/**
 * «End»: the Pomodoro stops for good. Returns the focus minutes spent in the session it cut short
 * (≥ 1, or 0 when it was a break or nothing had passed), to log.
 */
export function finishPomodoro(
  state: PomodoroState,
  now: number,
): { state: PomodoroState; focusMinutes: number } {
  if (state.finished) return { state, focusMinutes: 0 };
  const minutes = focusedMinutes(state.timer, now);
  return {
    state: { ...state, timer: pause(state.timer, now), finished: true },
    focusMinutes: minutes,
  };
}

/** Share of the current phase still left, 0…1 (the ring's arc); 0 once finished. */
export function progress(state: PomodoroState, now: number): number {
  if (state.finished) return 0;
  const total = state.timer.minutes * 60_000;
  return total <= 0 ? 0 : Math.min(1, Math.max(0, remainingMs(state.timer, now) / total));
}

export function toggleGoal(state: PomodoroState, taskId: string): PomodoroState {
  const has = state.goalTaskIds.includes(taskId);
  return {
    ...state,
    goalTaskIds: has
      ? state.goalTaskIds.filter((id) => id !== taskId)
      : [...state.goalTaskIds, taskId],
  };
}

/** Revives a stored Pomodoro; anything malformed or inconsistent gives null. */
export function parsePomodoro(value: unknown): PomodoroState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const plan = parsePlan(v.plan);
  const timer = parseTimer(v.timer);
  if (!plan || !timer) return null;
  if (!intIn(v.session, 1, plan.sessions) || typeof v.finished !== 'boolean') return null;
  if (!Array.isArray(v.goalTaskIds) || !v.goalTaskIds.every((x) => typeof x === 'string')) {
    return null;
  }
  const expected = timer.phase === 'focus' ? plan.focusMinutes : plan.breakMinutes;
  if (timer.minutes !== expected) return null;
  return {
    plan,
    timer,
    session: v.session,
    goalTaskIds: [...new Set(v.goalTaskIds as string[])],
    finished: v.finished,
  };
}
