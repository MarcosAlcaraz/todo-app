import { describe, expect, it } from 'vitest';
import { scrollTargetFor } from './keyboard';

describe('keeping the field above the keyboard', () => {
  it('scrolls down just enough when the field is under the keyboard', () => {
    // Visible window 0–400 once the keyboard is open; the field sits at 500–540.
    expect(scrollTargetFor({ top: 500, height: 40, scrollY: 0, viewport: 400 })).toBe(164);
  });

  it('does nothing when the field is already visible', () => {
    expect(scrollTargetFor({ top: 100, height: 40, scrollY: 0, viewport: 400 })).toBeNull();
  });

  it('scrolls up when the field is above the window, never below zero', () => {
    expect(scrollTargetFor({ top: 50, height: 40, scrollY: 300, viewport: 400 })).toBe(26);
    expect(scrollTargetFor({ top: 10, height: 40, scrollY: 300, viewport: 400 })).toBe(0);
  });
});
