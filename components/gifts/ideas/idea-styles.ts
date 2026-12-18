import { Typography } from "../../../lib/typography";

// Figma "09 · Gift ideas" (7052:10497): shared geometry of the idea rows.
export const IDEA_ROW_FILL = "rgba(255,255,255,0.75)";
export const IDEA_ROW_RADIUS = 14;
export const IDEA_THUMB_SIZE = 56;
export const IDEA_THUMB_RADIUS = 10;

/** 12pt copy on the frames' 16pt leading. */
export const ideaMeta = { ...Typography.addMenuSubtitle, lineHeight: 16 };

// iOS App Transport Security refuses plaintext `http://` images; the same
// host almost always serves the image over https.
export const toSecureImageUrl = (url: string) =>
  url.startsWith("http://") ? `https://${url.slice("http://".length)}` : url;

export const formatPrice = (price: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(price);
