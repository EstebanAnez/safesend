/**
 * Brand colors, mirrored from SafeSend-brand/brand-tokens.css (the source of truth).
 *
 * The CDS theme needs literal colors: CDS blends hover and pressed states in JavaScript,
 * so a `var(--ss-teal)` reference would break them. brand.test.ts fails if any value here
 * drifts from the CSS file.
 */
export const BRAND = {
  teal: '#007A75',
  tealHover: '#00655F',
  tealPressed: '#005A56',
  tealSoft: '#E1F1EE',
  aqua: '#7FF0DD',
  ink: '#0A1A1F',
  inkMuted: '#4A5A5F',
  surface: '#F3F6F5',
  card: '#FFFFFF',
  border: '#D9E2DF',
  allowFg: '#17663F',
  allowBg: '#E3F4EA',
  warnFg: '#8A5A0B',
  warnBg: '#FBF0DA',
  blockFg: '#A6311E',
  blockBg: '#FBE4DF',
} as const;

/** The CSS variable each brand color comes from. */
export const BRAND_CSS_VAR: Record<keyof typeof BRAND, string> = {
  teal: '--ss-teal',
  tealHover: '--ss-teal-hover',
  tealPressed: '--ss-teal-pressed',
  tealSoft: '--ss-teal-soft',
  aqua: '--ss-aqua',
  ink: '--ss-ink',
  inkMuted: '--ss-ink-muted',
  surface: '--ss-surface',
  card: '--ss-card',
  border: '--ss-border',
  allowFg: '--ss-allow-fg',
  allowBg: '--ss-allow-bg',
  warnFg: '--ss-warn-fg',
  warnBg: '--ss-warn-bg',
  blockFg: '--ss-block-fg',
  blockBg: '--ss-block-bg',
};

/** '#007A75' -> 'rgb(0,122,117)', the format CDS themes use. */
export function rgb(hex: string, alpha?: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const parts = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  return alpha === undefined ? `rgb(${parts})` : `rgba(${parts},${alpha})`;
}
