import { describe, expect, it } from 'vitest';
import { markBoxes, strokeBox } from './brand-mark';

describe('brand mark geometry', () => {
  it('a horizontal stroke is a pill from cap to cap', () => {
    expect(strokeBox([24, 14], [42, 14], 4, 1)).toEqual({
      left: 22,
      top: 12,
      width: 22,
      height: 4,
      borderRadius: 2,
      rotate: 0,
    });
  });

  it('the check strokes go down then up, centred on their segment', () => {
    const short = strokeBox([6, 13.5], [10, 17.5], 4, 1);
    expect(short.rotate).toBeCloseTo(45);
    expect(short.left + short.width / 2).toBeCloseTo(8);
    expect(short.top + short.height / 2).toBeCloseTo(15.5);
    expect(strokeBox([10, 17.5], [18, 9], 4, 1).rotate).toBeCloseTo(-46.7, 1);
  });

  it('scales with the size: 5 strokes and 2 dots inside the box', () => {
    const boxes = markBoxes(24);
    expect(boxes).toHaveLength(7);
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.left + b.width).toBeLessThanOrEqual(24);
    }
    expect(boxes[5]).toMatchObject({ width: 2.5, height: 2.5, borderRadius: 1.25 });
  });
});
