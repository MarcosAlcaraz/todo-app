/**
 * focus-timer: a focus (Pomodoro-style) timer as plain data, so the web and the phone share the rules
 * and survive reloads (the state is a timestamp, not a running interval).
 */

export const FOCUS_PRESETS: readonly number[] = [15, 25, 45, 60];
export const DEFAULT_FOCUS_MINUTES = 25;
export const SHORT_BREAK_MINUTES = 5;
export const LONG_BREAK_MINUTES = 15;
/** A long break comes after this many focus rounds. */
export const ROUNDS_BEFORE_LONG_BREAK = 4;
/** Up to 8 hours (change pomodoro); the API and the database accept the same range. */
export const MAX_FOCUS_MINUTES = 480;

export type FocusPhase = 'focus' | 'break';

export interface FocusTimer {
  phase: FocusPhase;
  /** Length of the current phase. */
  minutes: number;
  /** Epoch ms when the current run started; null while paused or not started. */
  runningSince: number | null;
  /** Time already spent in this phase before `runningSince`. */
  elapsedMs: number;
  /** Focus rounds finished in this sitting. */
  rounds: number;
  /** Task the focus is on, if any. */
  taskId: string | null;
}

export function newTimer(
  minutes = DEFAULT_FOCUS_MINUTES,
  taskId: string | null = null,
): FocusTimer {
  return { phase: 'focus', minutes, runningSince: null, elapsedMs: 0, rounds: 0, taskId };
}

export const isRunning = (timer: FocusTimer) => timer.runningSince !== null;

function elapsed(timer: FocusTimer, now: number): number {
  return (
    timer.elapsedMs + (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince))
  );
}

/** Milliseconds left in the phase (0 when it is over). */
export function remainingMs(timer: FocusTimer, now: number): number {
  return Math.max(0, timer.minutes * 60_000 - elapsed(timer, now));
}

/** Epoch ms when the running phase ends; null when paused. */
export function endsAt(timer: FocusTimer, now: number): number | null {
  return timer.runningSince === null ? null : now + remainingMs(timer, now);
}

export const isOver = (timer: FocusTimer, now: number) => remainingMs(timer, now) === 0;

export function start(timer: FocusTimer, now: number): FocusTimer {
  return timer.runningSince === null ? { ...timer, runningSince: now } : timer;
}

export function pause(timer: FocusTimer, now: number): FocusTimer {
  return timer.runningSince === null
    ? timer
    : { ...timer, elapsedMs: elapsed(timer, now), runningSince: null };
}

/** Back to the start of the current phase, stopped. */
export function reset(timer: FocusTimer): FocusTimer {
  return { ...timer, runningSince: null, elapsedMs: 0 };
}

/** Focus minutes actually spent (whole minutes, at least 1 if any time passed). */
export function focusedMinutes(timer: FocusTimer, now: number): number {
  if (timer.phase !== 'focus') return 0;
  const ms = Math.min(elapsed(timer, now), timer.minutes * 60_000);
  return ms <= 0 ? 0 : Math.max(1, Math.round(ms / 60_000));
}

/**
 * Next phase after the current one ends (or is skipped): a focus round leads to a break (a long
 * one every `ROUNDS_BEFORE_LONG_BREAK`), a break to a new focus round of `focusMinutes`. The next
 * phase starts right away when `autoStart`, else waits for «Start».
 */
export function next(
  timer: FocusTimer,
  now: number,
  focusMinutes: number,
  autoStart = false,
): FocusTimer {
  const since = autoStart ? now : null;
  if (timer.phase === 'focus') {
    const rounds = timer.rounds + 1;
    const long = rounds % ROUNDS_BEFORE_LONG_BREAK === 0;
    return {
      ...timer,
      phase: 'break',
      minutes: long ? LONG_BREAK_MINUTES : SHORT_BREAK_MINUTES,
      runningSince: since,
      elapsedMs: 0,
      rounds,
    };
  }
  return { ...timer, phase: 'focus', minutes: focusMinutes, runningSince: since, elapsedMs: 0 };
}

/** `mm:ss` (or `h:mm:ss`) of a duration. */
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Revives a stored timer; anything malformed gives null. */
export function parseTimer(value: unknown): FocusTimer | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const okNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (
    (v.phase !== 'focus' && v.phase !== 'break') ||
    !okNum(v.minutes) ||
    (v.minutes as number) > MAX_FOCUS_MINUTES ||
    !(v.runningSince === null || okNum(v.runningSince)) ||
    !okNum(v.elapsedMs) ||
    !okNum(v.rounds) ||
    !(v.taskId === null || typeof v.taskId === 'string')
  ) {
    return null;
  }
  return {
    phase: v.phase,
    minutes: v.minutes as number,
    runningSince: v.runningSince as number | null,
    elapsedMs: v.elapsedMs as number,
    rounds: v.rounds as number,
    taskId: v.taskId as string | null,
  };
}

export interface FocusSessionDto {
  id: string;
  taskId: string | null;
  minutes: number;
  /** Local day the session ended (the client's calendar). */
  day: string;
  endedAt: string;
}

export interface CreateFocusSessionRequest {
  taskId?: string | null;
  minutes: number;
  day: string;
}

export interface FocusStats {
  today: { minutes: number; sessions: number };
  /** Last 7 days, today included, oldest first. */
  days: { day: string; minutes: number }[];
  /** Tasks with the most focus time in those 7 days (up to 5). */
  tasks: { taskId: string; title: string; minutes: number }[];
}
