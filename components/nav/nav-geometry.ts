/**
 * Floating nav geometry (Figma "Nav · floating pill", 7148:11235). The pill
 * and the + circle are both this tall.
 */
export const NAV_PILL_HEIGHT = 65;

/** The nav row stops growing at this width and centers. */
export const NAV_MAX_WIDTH = 800;

/** The 402×874 frames put the pill's bottom 30pt above the screen edge, over
 * a 34pt home-indicator inset: it overlaps the inset by 4pt. */
const INSET_OVERLAP = 4;
/** Phones without a home indicator still need the pill off the edge. */
const MIN_BOTTOM = 12;

/** Distance from the screen bottom to the nav's bottom edge. */
export function navBottomOffset(insetBottom: number): number {
  return Math.max(insetBottom - INSET_OVERLAP, MIN_BOTTOM);
}

/** How much of the screen bottom the nav covers: scrolling content and
 * drawers that sit above the nav clear this much. */
export function navClearance(insetBottom: number): number {
  return NAV_PILL_HEIGHT + navBottomOffset(insetBottom);
}
