import { describe, expect, it } from 'vitest';
import { swipeOutcome, SWIPE_COMPLETE_AT } from './swipe';

describe('swiping a task row', () => {
  it('completes only past the threshold to the right', () => {
    expect(swipeOutcome(SWIPE_COMPLETE_AT, 160, true)).toBe('complete');
    expect(swipeOutcome(SWIPE_COMPLETE_AT - 1, 160, true)).toBe('close');
    expect(swipeOutcome(200, 160, false)).toBe('close');
  });

  it('stays open on its actions after half of them to the left', () => {
    expect(swipeOutcome(-80, 160, true)).toBe('open');
    expect(swipeOutcome(-79, 160, true)).toBe('close');
    expect(swipeOutcome(-200, 0, true)).toBe('close');
  });
});
