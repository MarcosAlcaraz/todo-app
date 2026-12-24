/** Room kept between the focused field and the keyboard (or the top edge). */
export const KEYBOARD_MARGIN = 24;

/**
 * Where a scroll view must scroll so a field (`top`/`height` in content coordinates) is fully in
 * its visible window; null when it already is.
 */
export function scrollTargetFor({
  top,
  height,
  scrollY,
  viewport,
  margin = KEYBOARD_MARGIN,
}: {
  top: number;
  height: number;
  scrollY: number;
  viewport: number;
  margin?: number;
}): number | null {
  const bottom = top + height + margin;
  if (bottom > scrollY + viewport) return Math.max(0, bottom - viewport);
  if (top - margin < scrollY) return Math.max(0, top - margin);
  return null;
}
