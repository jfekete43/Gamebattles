/** Color helpers for team crests and banners. */

const DARK_TEXT = "#07090e";
const LIGHT_TEXT = "#ffffff";

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a #rrggbb color, or null if it isn't one. */
export function luminance(hex: string): number | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** White or near-black, whichever reads better on a solid background of `hex`. */
export function textOn(hex: string): string {
  const l = luminance(hex);
  if (l === null) return LIGHT_TEXT;
  const againstWhite = 1.05 / (l + 0.05);
  const againstDark = (l + 0.05) / (luminance(DARK_TEXT)! + 0.05);
  return againstWhite >= againstDark ? LIGHT_TEXT : DARK_TEXT;
}
