import { describe, expect, it } from 'vitest';
import { positionAfter, positionBetween } from '../src/lib/position.js';

const byC = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

describe('positionAfter', () => {
  it('starts at a0 and always sorts after the previous value (C collation)', () => {
    let last: string | undefined;
    const all: string[] = [];
    for (let i = 0; i < 200; i++) {
      const next = positionAfter(last);
      if (last) expect(byC(last, next)).toBeLessThan(0);
      all.push(next);
      last = next;
    }
    expect(all[0]).toBe('a0');
    expect([...all].sort(byC)).toEqual(all);
    expect(new Set(all).size).toBe(all.length);
  });

  it('extends the string when the last character is already the maximum', () => {
    const next = positionAfter('az');
    expect(byC('az', next)).toBeLessThan(0);
    expect(next.length).toBeGreaterThan(1);
  });
});

describe('positionBetween', () => {
  it('keeps 200 repeated insertions between two neighbours sorted and unique', () => {
    const lo = 'a0';
    let hi = 'a1';
    const keys: string[] = [];
    // Always insert right before the previous result (worst case for key growth).
    for (let i = 0; i < 200; i++) {
      const k = positionBetween(lo, hi);
      expect(byC(lo, k)).toBeLessThan(0);
      expect(byC(k, hi)).toBeLessThan(0);
      expect(k.endsWith('0')).toBe(false);
      keys.push(k);
      hi = k;
    }
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort(byC)).toEqual([...keys].reverse());
    // Mirror case: always right after the previous result.
    let low = 'a0';
    const up: string[] = [];
    for (let i = 0; i < 200; i++) {
      const k = positionBetween(low, 'a1');
      expect(byC(low, k)).toBeLessThan(0);
      expect(byC(k, 'a1')).toBeLessThan(0);
      up.push(k);
      low = k;
    }
    expect([...up].sort(byC)).toEqual(up);
    expect(new Set(up).size).toBe(up.length);
  });

  it('goes before the first key, even a legacy one ending in 0', () => {
    let first = 'a0';
    for (let i = 0; i < 50; i++) {
      const k = positionBetween(null, first);
      expect(byC(k, first)).toBeLessThan(0);
      expect(k.endsWith('0')).toBe(false);
      first = k;
    }
    const k = positionBetween('Z', 'a0');
    expect(byC('Z', k)).toBeLessThan(0);
    expect(byC(k, 'a0')).toBeLessThan(0);
  });

  it('treats a null next as positionAfter and rejects prev >= next', () => {
    expect(positionBetween('a3', null)).toBe(positionAfter('a3'));
    expect(positionBetween(null, null)).toBe('a0');
    expect(() => positionBetween('a1', 'a1')).toThrow();
    expect(() => positionBetween('a2', 'a1')).toThrow();
  });
});
