import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUndoQueue } from './undo';

describe('undo queue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('commits after the delay unless undone', () => {
    const q = createUndoQueue(5000);
    const commit = vi.fn();
    const undo = vi.fn();
    const seen: (string | null)[] = [];
    q.subscribe((o) => seen.push(o?.message ?? null));
    q.offer('borrada', undo, { commit, hiddenTaskId: 't1' });
    expect(q.current()).toMatchObject({ message: 'borrada', hiddenTaskId: 't1' });
    vi.advanceTimersByTime(4999);
    expect(commit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledOnce();
    expect(undo).not.toHaveBeenCalled();
    expect(seen).toEqual(['borrada', null]);
  });

  it('undo runs the undo action and never commits', () => {
    const q = createUndoQueue(5000);
    const commit = vi.fn();
    const undo = vi.fn();
    const closed = vi.fn();
    q.subscribe((_, how) => how && closed(how));
    q.offer('borrada', undo, { commit, hiddenTaskId: 't9' });
    q.undo();
    expect(closed).toHaveBeenCalledWith({ how: 'undo', hiddenTaskId: 't9' });
    vi.advanceTimersByTime(10000);
    expect(undo).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
    expect(q.current()).toBeNull();
  });

  it('a new offer commits the previous one', () => {
    const q = createUndoQueue(5000);
    const first = vi.fn();
    q.offer('una', vi.fn(), { commit: first });
    q.offer('otra', vi.fn());
    expect(first).toHaveBeenCalledOnce();
    expect(q.current()?.message).toBe('otra');
    q.flush();
    expect(q.current()).toBeNull();
  });
});
