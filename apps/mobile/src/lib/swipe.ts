/** Width of each action uncovered by swiping a row to the left. */
export const SWIPE_ACTION_WIDTH = 80;
/** How far a row must travel to the right to complete its task. */
export const SWIPE_COMPLETE_AT = 96;

/** What a released swipe does: complete (far right), stay open on its actions, or close. */
export function swipeOutcome(
  position: number,
  actionsWidth: number,
  canComplete: boolean,
): 'complete' | 'open' | 'close' {
  if (canComplete && position >= SWIPE_COMPLETE_AT) return 'complete';
  if (actionsWidth > 0 && position <= -actionsWidth / 2) return 'open';
  return 'close';
}
