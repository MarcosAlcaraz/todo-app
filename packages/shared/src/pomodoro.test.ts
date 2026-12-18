import { describe, expect, it } from 'vitest';
import { formatClock, MAX_FOCUS_MINUTES, remainingMs } from './focus.js';
import {
  advance,
  DEFAULT_PLAN,
  finishPomodoro,
  newPomodoro,
  parsePlan,
  parsePomodoro,
  pausePomodoro,
  progress,
  restartSession,
  setPlan,
  splitMinutes,
  startPomodoro,
  status,
  toggleGoal,
  validatePlan,
} from './pomodoro.js';

const MIN = 60_000;
const T0 = 1_000_000;

describe('pomodoro plan', () => {
  it('defaults to 25 / 4 / 5 and allows up to 8 hours', () => {
    expect(DEFAULT_PLAN).toEqual({ focusMinutes: 25, sessions: 4, breakMinutes: 5 });
    expect(MAX_FOCUS_MINUTES).toBe(480);
    expect(validatePlan({ focusMinutes: 480, sessions: 12, breakMinutes: 60 })).toBe(true);
    expect(validatePlan({ focusMinutes: 1, sessions: 1, breakMinutes: 0 })).toBe(true);
  });

  it('rejects out-of-range or non-integer plans', () => {
    for (const bad of [
      { focusMinutes: 0, sessions: 4, breakMinutes: 5 },
      { focusMinutes: 481, sessions: 4, breakMinutes: 5 },
      { focusMinutes: 25, sessions: 0, breakMinutes: 5 },
      { focusMinutes: 25, sessions: 13, breakMinutes: 5 },
      { focusMinutes: 25, sessions: 4, breakMinutes: -1 },
      { focusMinutes: 25, sessions: 4, breakMinutes: 61 },
      { focusMinutes: 2.5, sessions: 4, breakMinutes: 5 },
    ]) {
      expect(validatePlan(bad)).toBe(false);
      expect(parsePlan(bad)).toBeNull();
    }
    expect(parsePlan('x')).toBeNull();
  });

  it('cannot start with an invalid plan', () => {
    const s = newPomodoro({ focusMinutes: 0, sessions: 4, breakMinutes: 5 });
    expect(status(startPomodoro(s, T0))).toBe('idle');
  });

  it('splits minutes into hours and minutes', () => {
    expect(splitMinutes(480)).toEqual({ hours: 8, minutes: 0 });
    expect(splitMinutes(95)).toEqual({ hours: 1, minutes: 35 });
  });

  it('a new plan applies only while idle, keeping the goals', () => {
    const s = toggleGoal(newPomodoro(), 't1');
    const plan = { focusMinutes: 90, sessions: 2, breakMinutes: 10 };
    expect(setPlan(s, plan).plan).toEqual(plan);
    expect(setPlan(s, plan).goalTaskIds).toEqual(['t1']);
    const running = startPomodoro(s, T0);
    expect(setPlan(running, plan)).toBe(running);
    expect(setPlan(pausePomodoro(running, T0 + MIN), plan).plan).toEqual(DEFAULT_PLAN);
  });
});

describe('pomodoro phases', () => {
  const plan = { focusMinutes: 25, sessions: 3, breakMinutes: 5 };

  it('pause keeps the elapsed time and resume continues from there', () => {
    let s = startPomodoro(newPomodoro(plan), T0);
    expect(status(s)).toBe('running');
    s = pausePomodoro(s, T0 + 10 * MIN);
    expect(status(s)).toBe('paused');
    expect(remainingMs(s.timer, T0 + 99 * MIN)).toBe(15 * MIN);
    s = startPomodoro(s, T0 + 100 * MIN);
    expect(remainingMs(s.timer, T0 + 105 * MIN)).toBe(10 * MIN);
  });

  it('a focus session leads to its break and the break to the next session, on its own', () => {
    const s = startPomodoro(newPomodoro(plan), T0);
    const a = advance(s, T0 + 25 * MIN + 1000);
    expect(a.focusMinutes).toEqual([25]);
    expect(a.began).toEqual([{ phase: 'break', session: 1 }]);
    expect(a.state.timer.phase).toBe('break');
    expect(a.state.timer.runningSince).toBe(T0 + 25 * MIN);
    expect(remainingMs(a.state.timer, T0 + 25 * MIN + 1000)).toBe(5 * MIN - 1000);

    const b = advance(a.state, T0 + 30 * MIN);
    expect(b.focusMinutes).toEqual([]);
    expect(b.state.session).toBe(2);
    expect(b.state.timer.phase).toBe('focus');
    expect(b.state.timer.runningSince).toBe(T0 + 30 * MIN);
  });

  it('a tab that slept chains every phase that already passed, exactly', () => {
    const s = startPomodoro(newPomodoro(plan), T0);
    // 25 + 5 + 25 + 5 = 60 min, then 7 min into session 3.
    const a = advance(s, T0 + 67 * MIN);
    expect(a.focusMinutes).toEqual([25, 25]);
    expect(a.state.session).toBe(3);
    expect(a.state.timer.runningSince).toBe(T0 + 60 * MIN);
    expect(remainingMs(a.state.timer, T0 + 67 * MIN)).toBe(18 * MIN);
  });

  it('a pause in the middle shifts the end of the phase', () => {
    let s = startPomodoro(newPomodoro(plan), T0);
    s = pausePomodoro(s, T0 + 10 * MIN);
    s = startPomodoro(s, T0 + 20 * MIN);
    const a = advance(s, T0 + 35 * MIN);
    expect(a.state.timer.phase).toBe('break');
    expect(a.state.timer.runningSince).toBe(T0 + 35 * MIN);
  });

  it('no break after the last session nor when the break is 0; then it is finished', () => {
    const s = startPomodoro(newPomodoro({ focusMinutes: 10, sessions: 2, breakMinutes: 0 }), T0);
    const a = advance(s, T0 + 10 * MIN);
    expect(a.state.session).toBe(2);
    expect(a.state.timer.phase).toBe('focus');
    const b = advance(a.state, T0 + 999 * MIN);
    expect(b.focusMinutes).toEqual([10]);
    expect(b.began).toEqual([{ phase: 'finished' }]);
    expect(status(b.state)).toBe('finished');
    expect(remainingMs(b.state.timer, T0 + 999 * MIN)).toBe(0);
    expect(progress(b.state, T0)).toBe(0);
    expect(advance(b.state, T0 + 2000 * MIN).focusMinutes).toEqual([]);
  });

  it('a finished Pomodoro starts over from session 1 with its goals', () => {
    const done = advance(
      startPomodoro(toggleGoal(newPomodoro({ ...plan, sessions: 1 }), 't1'), T0),
      T0 + 30 * MIN,
    ).state;
    const again = startPomodoro(done, T0 + 40 * MIN);
    expect(again.session).toBe(1);
    expect(again.finished).toBe(false);
    expect(again.goalTaskIds).toEqual(['t1']);
    expect(status(again)).toBe('running');
  });

  it('remaining time is never negative', () => {
    const s = startPomodoro(newPomodoro(plan), T0);
    expect(remainingMs(s.timer, T0 + 10_000 * MIN)).toBe(0);
  });

  it('«restart session» puts the phase back to its full length, stopped', () => {
    const s = restartSession(startPomodoro(newPomodoro(plan), T0));
    expect(status(s)).toBe('idle');
    expect(remainingMs(s.timer, T0 + 5 * MIN)).toBe(25 * MIN);
  });

  it('«end» logs the focus minutes spent (≥ 1) and finishes', () => {
    const s = startPomodoro(newPomodoro(plan), T0);
    const a = finishPomodoro(s, T0 + 12 * MIN + 10_000);
    expect(a.focusMinutes).toBe(12);
    expect(status(a.state)).toBe('finished');
    expect(finishPomodoro(s, T0).focusMinutes).toBe(0);
    expect(finishPomodoro(s, T0 + 20_000).focusMinutes).toBe(1);
    // During a break nothing is logged.
    const brk = advance(s, T0 + 26 * MIN).state;
    expect(finishPomodoro(brk, T0 + 27 * MIN).focusMinutes).toBe(0);
  });

  it('progress is the share of the phase left, for the ring', () => {
    const s = startPomodoro(newPomodoro(plan), T0);
    expect(progress(newPomodoro(plan), T0)).toBe(1);
    expect(progress(s, T0 + 5 * MIN)).toBeCloseTo(0.8);
    expect(progress(s, T0 + 25 * MIN)).toBe(0);
  });

  it('formats 8 hours as H:MM:SS', () => {
    expect(formatClock(480 * MIN)).toBe('8:00:00');
    expect(formatClock(25 * MIN)).toBe('25:00');
  });
});

describe('pomodoro goals and storage', () => {
  it('toggles goals', () => {
    let s = toggleGoal(newPomodoro(), 't1');
    s = toggleGoal(s, 't2');
    expect(s.goalTaskIds).toEqual(['t1', 't2']);
    expect(toggleGoal(s, 't1').goalTaskIds).toEqual(['t2']);
  });

  it('round-trips through JSON and drops invalid saved states', () => {
    const s = startPomodoro(
      toggleGoal(newPomodoro({ ...DEFAULT_PLAN, focusMinutes: 300 }), 't1'),
      T0,
    );
    expect(parsePomodoro(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parsePomodoro(null)).toBeNull();
    expect(parsePomodoro({ ...s, session: 5 })).toBeNull();
    expect(parsePomodoro({ ...s, goalTaskIds: [1] })).toBeNull();
    expect(parsePomodoro({ ...s, plan: { ...s.plan, sessions: 20 } })).toBeNull();
    expect(parsePomodoro({ ...s, timer: { ...s.timer, minutes: 999 } })).toBeNull();
    expect(parsePomodoro({ ...s, timer: { ...s.timer, minutes: 25 } })).toBeNull();
    expect(parsePomodoro({ ...s, finished: 'no' })).toBeNull();
  });
});
