import { describe, expect, it } from 'vitest';
import {
  endsAt,
  focusedMinutes,
  formatClock,
  isOver,
  newTimer,
  next,
  parseTimer,
  pause,
  remainingMs,
  reset,
  start,
} from './focus.js';

const MIN = 60_000;

describe('focus timer', () => {
  it('counts down while running and keeps the time while paused', () => {
    let t = start(newTimer(25), 0);
    expect(remainingMs(t, 10 * MIN)).toBe(15 * MIN);
    expect(endsAt(t, 10 * MIN)).toBe(25 * MIN);
    t = pause(t, 10 * MIN);
    expect(remainingMs(t, 50 * MIN)).toBe(15 * MIN);
    expect(endsAt(t, 50 * MIN)).toBeNull();
    t = start(t, 50 * MIN);
    expect(remainingMs(t, 60 * MIN)).toBe(5 * MIN);
    expect(isOver(t, 65 * MIN)).toBe(true);
    expect(remainingMs(t, 90 * MIN)).toBe(0);
    expect(focusedMinutes(t, 90 * MIN)).toBe(25);
    expect(reset(t)).toMatchObject({ runningSince: null, elapsedMs: 0 });
  });

  it('alternates focus and breaks, with a long break every fourth round', () => {
    let t = newTimer(25, 'task-1');
    const breaks: number[] = [];
    for (let i = 0; i < 4; i++) {
      t = next(t, 0, 25);
      breaks.push(t.minutes);
      expect(t.phase).toBe('break');
      t = next(t, 0, 45, true);
      expect(t).toMatchObject({ phase: 'focus', minutes: 45, runningSince: 0, taskId: 'task-1' });
    }
    expect(breaks).toEqual([5, 5, 5, 15]);
    expect(t.rounds).toBe(4);
  });

  it('reports focused minutes only for focus phases', () => {
    const t = start(newTimer(25), 0);
    expect(focusedMinutes(t, 0)).toBe(0);
    expect(focusedMinutes(t, 20_000)).toBe(1);
    expect(focusedMinutes(t, 12.4 * MIN)).toBe(12);
    expect(focusedMinutes(next(t, 0, 25), 3 * MIN)).toBe(0);
  });

  it('formats the clock', () => {
    expect(formatClock(25 * MIN)).toBe('25:00');
    expect(formatClock(61_500)).toBe('01:02');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(90 * MIN)).toBe('1:30:00');
  });

  it('revives stored timers and rejects junk', () => {
    const t = start(newTimer(15, null), 1000);
    expect(parseTimer(JSON.parse(JSON.stringify(t)))).toEqual(t);
    expect(parseTimer(null)).toBeNull();
    expect(parseTimer({ ...t, phase: 'nap' })).toBeNull();
    expect(parseTimer({ ...t, minutes: 999 })).toBeNull();
    expect(parseTimer({ ...t, elapsedMs: -1 })).toBeNull();
  });
});
