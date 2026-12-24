/**
 * Geometry of the It's Done mark (packages/shared/brand/mark.svg, viewBox 48×48, stroke 4, round
 * caps) as plain boxes, so the app can draw it with Views (no SVG module).
 */
export interface MarkBox {
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: number;
  /** Degrees, around the box centre. */
  rotate: number;
}

type Point = readonly [number, number];

const STROKE = 4;
const SEGMENTS: readonly (readonly [Point, Point])[] = [
  // Check: M6 13.5 l4 4 8-8.5
  [
    [6, 13.5],
    [10, 17.5],
  ],
  [
    [10, 17.5],
    [18, 9],
  ],
  // Lines
  [
    [24, 14],
    [42, 14],
  ],
  [
    [24, 26],
    [42, 26],
  ],
  [
    [24, 37.5],
    [36, 37.5],
  ],
];
const DOTS: readonly Point[] = [
  [12, 26],
  [12, 37.5],
];
const DOT_RADIUS = 2.5;

/** A round-capped stroke from `a` to `b`: a pill as long as the segment plus the caps. */
export function strokeBox(a: Point, b: Point, width: number, scale: number): MarkBox {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) + width;
  const cx = (a[0] + b[0]) / 2;
  const cy = (a[1] + b[1]) / 2;
  return {
    left: (cx - length / 2) * scale,
    top: (cy - width / 2) * scale,
    width: length * scale,
    height: width * scale,
    borderRadius: (width / 2) * scale,
    rotate: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** Every box of the mark drawn `size` points wide. */
export function markBoxes(size: number): MarkBox[] {
  const scale = size / 48;
  return [
    ...SEGMENTS.map(([a, b]) => strokeBox(a, b, STROKE, scale)),
    ...DOTS.map(([x, y]) => ({
      left: (x - DOT_RADIUS) * scale,
      top: (y - DOT_RADIUS) * scale,
      width: DOT_RADIUS * 2 * scale,
      height: DOT_RADIUS * 2 * scale,
      borderRadius: DOT_RADIUS * scale,
      rotate: 0,
    })),
  ];
}
