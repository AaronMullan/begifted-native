import type { TextStyle } from "react-native";

/**
 * Typography tokens mirrored from Figma file "BeGifted pages_FINAL_for-dev"
 * (file SUQTk93YAXlLo7NxkXC7Br, "BeGifted Design Elements" node 28:47).
 *
 * The BG* tokens are the canonical text styles defined in the design file.
 * Display/serif tokens use Poltawski Nowy; UI/sans tokens use DM Sans.
 *
 * Apply via React Native Paper's <Text style={Typography.h1}> or by spreading
 * onto a custom StyleSheet entry.
 *
 * The design frames are 402pt wide (iPhone 16/17 Pro logical width), so the raw
 * Figma font sizes map 1:1 to React Native points.
 */

export const FontFamily = {
  serif: {
    regular: "PoltawskiNowy_400Regular",
    medium: "PoltawskiNowy_500Medium",
    semibold: "PoltawskiNowy_600SemiBold",
    bold: "PoltawskiNowy_700Bold",
  },
  sans: {
    regular: "DMSans_400Regular",
    medium: "DMSans_500Medium",
    semibold: "DMSans_600SemiBold",
  },
  // Legacy display face kept for screens that still use Fraunces
  fraunces: {
    regular: "Fraunces_400Regular",
    italic: "Fraunces_400Regular_Italic",
    semibold: "Fraunces_600SemiBold",
  },
  mono: {
    regular: "AzeretMono_400Regular",
  },
  body: {
    regular: "RobotoFlex_400Regular",
  },
} as const;

/**
 * lineHeight values are the raw design points. React Native already multiplies
 * a numeric lineHeight by the OS font scale natively (both platforms, when
 * allowFontScaling is on — the default), exactly like fontSize, so a pinned
 * line box stays proportional to the glyph at every Dynamic Type size. Never
 * re-multiply by PixelRatio.getFontScale() in JS: that double-scales the box —
 * phantom leading at large text sizes and, at below-default sizes, a box
 * smaller than the glyph, which vertically clips the text.
 */

export const Typography = {
  h1: {
    fontFamily: FontFamily.serif.semibold,
    fontSize: 32,
    lineHeight: 33,
  } satisfies TextStyle,
  h2: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 22,
    // Fixed 28px line box (published token): 22/23 clipped Poltawski
    // descenders on subpage titles.
    lineHeight: 28,
  } satisfies TextStyle,
  h3: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 16,
    lineHeight: 17,
  } satisfies TextStyle,
  subhead: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 16,
  } satisfies TextStyle,
  // Bottom-drawer titles (Figma drawer frames 4959:2586 / 4883:6125:
  // Poltawski Bold 20, normal leading).
  drawerTitle: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 20,
    lineHeight: 26,
  } satisfies TextStyle,
  // Small body copy (Figma "body13": DM Sans 400 13/16) — drawer prompts,
  // conversation answer text.
  body13: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 13,
    lineHeight: 16,
  } satisfies TextStyle,
  // Toast message (Figma "toast · removed", 7042:6796): DM Sans 500 15 in a
  // 20pt text box.
  toast: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 15,
    lineHeight: 20,
  } satisfies TextStyle,
  // Body copy ("copyblock" in the FINAL file): DM Sans 400 14/18. Intro
  // paragraphs and expanded FAQ answers.
  copyblock: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 14,
    lineHeight: 18,
  } satisfies TextStyle,
  eyebrow: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 11,
  } satisfies TextStyle,
  // Toggle sub-copy / helper text (Figma "caption": DM Sans 400 12/15).
  caption: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 12,
    lineHeight: 15,
  } satisfies TextStyle,
  // Form field labels (Figma "fieldLabel": DM Sans 500 12/15).
  fieldLabel: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 12,
    lineHeight: 15,
  } satisfies TextStyle,
  // Chip/tag text (Figma "tagLabel": DM Sans 500 13).
  tagLabel: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 13,
  } satisfies TextStyle,
  // Billing plan name (Figma "planName": DM Sans 600 20/24).
  planName: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 20,
    lineHeight: 24,
  } satisfies TextStyle,
  // Card headline in sans (Figma "empty state", 7042:6442: DM Sans 600 18,
  // normal leading).
  cardHeadline: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 18,
  } satisfies TextStyle,
  largeCta: {
    fontFamily: FontFamily.sans.semibold,
    // The published Figma token is 14/18, not the 16/20 in DEV-243's table —
    // both redesign frames (4305:1504, 4170:15802) report largeCta 14/18.
    fontSize: 14,
    lineHeight: 18,
  } satisfies TextStyle,
  smallCta: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 12,
    lineHeight: 16,
  } satisfies TextStyle,
  sectionHeadAc: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 12,
    // Tight line box (= the glyph; Figma publishes 100% line height) so the
    // label doesn't add phantom leading above/below itself. Section spacing is
    // owned by the layout gaps (Spacing.sectionGap above,
    // Spacing.sectionHeadToContent below); an inflated lineHeight here
    // double-counted it and pushed the heads ~8pt too far from both the
    // preceding module and the cards.
    lineHeight: 12,
    textTransform: "uppercase",
  } satisfies TextStyle,
  // Title-case top copy (Figma "BG top copy": Poltawski Nowy 600 12/14)
  topCopy: {
    fontFamily: FontFamily.serif.semibold,
    fontSize: 12,
    lineHeight: 14,
    textTransform: "capitalize",
  } satisfies TextStyle,
  // Primary module headline (Figma "module: primary")
  moduleHeadline: {
    fontFamily: FontFamily.serif.medium,
    fontSize: 32,
    lineHeight: 33,
  } satisfies TextStyle,
  // Avatar initials. No lineHeight: the avatar container centers the glyph;
  // Figma's 50 line box is the pill height, not a text metric.
  avatarInitials: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 14,
  } satisfies TextStyle,
  // Bottom-nav labels. No lineHeight: the nav centers labels via flex, and a
  // pinned line box would stretch the nav row at large Dynamic Type.
  navLabel: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 9.625,
  } satisfies TextStyle,
  // Opening conversation (Figma "02 · Opening", 7052:10464).
  openingGreeting: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 36,
    lineHeight: 42,
  } satisfies TextStyle,
  openingTitle: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 30,
    lineHeight: 36,
  } satisfies TextStyle,
  openingLead: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 17,
    lineHeight: 24,
  } satisfies TextStyle,
  chatBubble: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 16,
    lineHeight: 22,
  } satisfies TextStyle,
  timelineTitle: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 16,
    lineHeight: 20.8,
  } satisfies TextStyle,
  chatInput: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 15,
    lineHeight: 19.5,
  } satisfies TextStyle,
  openingAccent: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 15,
    lineHeight: 19.5,
  } satisfies TextStyle,
  summaryLine: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 14,
    lineHeight: 18.2,
  } satisfies TextStyle,
  privacyLine: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 12,
    lineHeight: 15.6,
  } satisfies TextStyle,
  progressLabel: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 11,
    lineHeight: 14.3,
  } satisfies TextStyle,
  summaryEyebrow: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  } satisfies TextStyle,
  // Home (Figma "03 · Home" 7148:11023, "06 · Lead card", "07 · Message
  // area"). DM Sans 700 in the frames maps to semibold, the heaviest loaded.
  leadEyebrow: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 12,
    lineHeight: 15.6,
  } satisfies TextStyle,
  leadTitle: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 31,
    lineHeight: 29,
  } satisfies TextStyle,
  leadSubtitle: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 14,
    lineHeight: 18.2,
  } satisfies TextStyle,
  leadStatus: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 16,
    lineHeight: 20.8,
  } satisfies TextStyle,
  leadStatusDetail: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 13,
    lineHeight: 16.9,
  } satisfies TextStyle,
  leadAction: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 14,
    lineHeight: 18.2,
  } satisfies TextStyle,
  momentBarTitle: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 15,
    lineHeight: 19.5,
  } satisfies TextStyle,
  momentBarMeta: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 14,
    lineHeight: 18.2,
  } satisfies TextStyle,
  messageLabel: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  } satisfies TextStyle,
  messageTitle: {
    fontFamily: FontFamily.serif.bold,
    fontSize: 19,
    lineHeight: 23,
  } satisfies TextStyle,
  messageLink: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 13,
    lineHeight: 16.9,
  } satisfies TextStyle,
  // Floating nav and + menu (Figma "04 · The +", 7148:12235).
  navTabLabel: {
    fontFamily: FontFamily.sans.medium,
    fontSize: 10,
    lineHeight: 13,
  } satisfies TextStyle,
  addMenuTitle: {
    fontFamily: FontFamily.sans.semibold,
    fontSize: 16,
    lineHeight: 20.8,
  } satisfies TextStyle,
  addMenuSubtitle: {
    fontFamily: FontFamily.sans.regular,
    fontSize: 12,
    lineHeight: 15.6,
  } satisfies TextStyle,
} as const;

/**
 * Radii used across Figma components.
 * Default card/tile radius is 12; legacy modules use 8.
 */
export const Radii = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 24,
} as const;
