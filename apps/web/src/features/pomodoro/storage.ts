import {
  DEFAULT_PLAN,
  newPomodoro,
  parsePlan,
  parsePomodoro,
  type PomodoroPlan,
  type PomodoroState,
} from '@todo/shared';

export const STATE_KEY = 'todo.pomodoro';
export const PLAN_KEY = 'todo.pomodoro.plan';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not persisted; the Pomodoro still works for this visit.
  }
}

export const loadPlan = (): PomodoroPlan => parsePlan(read(PLAN_KEY)) ?? DEFAULT_PLAN;
export const savePlan = (plan: PomodoroPlan) => write(PLAN_KEY, plan);

/** The stored Pomodoro, or a new one with the remembered plan (an invalid saved state is dropped). */
export const loadPomodoro = (): PomodoroState =>
  parsePomodoro(read(STATE_KEY)) ?? newPomodoro(loadPlan());
export const savePomodoro = (state: PomodoroState) => write(STATE_KEY, state);
