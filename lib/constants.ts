/**
 * Shared constants for the BeGifted app
 */

// Header height to account for when positioning content
export const HEADER_HEIGHT = 120;

// Screen-bottom area the floating nav covers on a phone with a home indicator
// (pill height plus its offset from the edge; see components/nav/nav-geometry).
// Scrollable content pads by this so its end clears the nav.
export const BOTTOM_NAV_HEIGHT = 95;

// Minimum gap between a CTA (or drawer edge) and the top of the software
// keyboard when it is open. Feed it to KeyboardAvoidingView's
// `keyboardVerticalOffset` so avoided content clears the keyboard by this gap.
export const KEYBOARD_CTA_GAP = 24;
