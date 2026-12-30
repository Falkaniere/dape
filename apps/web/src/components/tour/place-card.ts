export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface Size {
  width: number;
  height: number;
}

/** Space between the card and what it explains, and between the card and the edge of the screen. */
const GAP = 20;
const MARGIN = 16;

/** Around the target, so that the light does not touch it. */
const PADDING = 6;
/** The line of the light, which stays on the screen. */
const LINE = 3;

const clamp = (value: number, max: number): number => Math.max(MARGIN, Math.min(value, max));

/** The lit part: a little larger than the target, cut where the screen ends so that its line is seen all around. */
export function lightAround(target: Box, screen: Size): Box {
  const top = Math.max(LINE, target.top - PADDING);
  const left = Math.max(LINE, target.left - PADDING);
  const bottom = Math.min(screen.height - LINE, target.top + target.height + PADDING);
  const right = Math.min(screen.width - LINE, target.left + target.width + PADDING);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Below the target when it fits, else above, else beside it (a column as tall as the screen), else at the edge that covers less of it. */
export function placeCard(target: Box, card: Size, screen: Size): { top: number; left: number } {
  const maxTop = screen.height - card.height - MARGIN;
  const maxLeft = screen.width - card.width - MARGIN;
  const centered = clamp(target.left + target.width / 2 - card.width / 2, maxLeft);
  const below = target.top + target.height + GAP;
  const above = target.top - card.height - GAP;
  if (below <= maxTop) return { top: below, left: centered };
  if (above >= MARGIN) return { top: above, left: centered };
  const middle = clamp(target.top + target.height / 2 - card.height / 2, maxTop);
  const before = target.left - card.width - GAP;
  if (before >= MARGIN) return { top: middle, left: before };
  const after = target.left + target.width + GAP;
  if (after <= maxLeft) return { top: middle, left: after };
  // The text starts at the left, so the card stays at the right.
  const coveredFromTop = MARGIN + card.height - target.top;
  const coveredFromBottom = target.top + target.height - maxTop;
  return { top: coveredFromTop <= coveredFromBottom ? MARGIN : Math.max(MARGIN, maxTop), left: Math.max(MARGIN, maxLeft) };
}
