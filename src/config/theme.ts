import { defaultTheme } from '@coinbase/cds-web/themes/defaultTheme';
import { BRAND, rgb } from './brand';

/**
 * The SafeSend brand as a CDS theme: CDS's supported way to restyle, so no
 * component internals are overridden. Teal is the brand (primary); Allow, Warn
 * and Block use their own status colors through CDS's positive, warning and
 * negative tokens, never teal.
 *
 * Dark mode: the kit defines ink and aqua for dark surfaces, but no dark status
 * colors, so dark mode keeps the CDS status colors. The derived values below
 * (marked) are mixes of kit colors or contrast fixes, not kit colors themselves.
 */
const display = 'var(--ss-font-display)';
const body = 'var(--ss-font-body)';
const mono = 'var(--ss-font-mono)';

export const safeSendTheme = {
  ...defaultTheme,
  id: 'safesend',
  lightColor: {
    ...defaultTheme.lightColor,
    fg: rgb(BRAND.ink),
    fgMuted: rgb(BRAND.inkMuted),
    fgPrimary: rgb(BRAND.teal),
    bg: rgb(BRAND.surface),
    bgElevation1: rgb(BRAND.card),
    bgElevation2: rgb(BRAND.card),
    bgInverse: rgb(BRAND.ink),
    bgPrimary: rgb(BRAND.teal),
    bgPrimaryWash: rgb(BRAND.tealSoft),
    bgLine: rgb(BRAND.border),
    bgLinePrimary: rgb(BRAND.teal),
    // Derived: teal at 40% over white.
    bgLinePrimarySubtle: 'rgb(153,202,200)',
    fgPositive: rgb(BRAND.allowFg),
    bgPositive: rgb(BRAND.allowFg),
    bgPositiveWash: rgb(BRAND.allowBg),
    fgWarning: rgb(BRAND.warnFg),
    bgWarning: rgb(BRAND.warnFg),
    bgWarningWash: rgb(BRAND.warnBg),
    fgNegative: rgb(BRAND.blockFg),
    bgNegative: rgb(BRAND.blockFg),
    bgNegativeWash: rgb(BRAND.blockBg),
  },
  darkColor: {
    ...defaultTheme.darkColor,
    fgPrimary: rgb(BRAND.aqua),
    // Derived: ink is lighter than the CDS dark background, so the CDS muted gray fell
    // below 4.5:1 on pressed surfaces (axe). This lighter gray clears it.
    fgMuted: 'rgb(160,170,176)',
    bg: rgb(BRAND.ink),
    bgLineInverse: rgb(BRAND.ink),
    bgPrimary: rgb(BRAND.aqua),
    // Derived: aqua at 12% over ink.
    bgPrimaryWash: 'rgb(24,52,54)',
    bgLinePrimary: rgb(BRAND.aqua),
  },
  // Illustrations (empty states) in teal and aqua. The green, red and orange parts too:
  // status colors are only for decisions and risk states (D44).
  lightIllustrationColor: {
    ...defaultTheme.lightIllustrationColor,
    primary: rgb(BRAND.teal),
    black: rgb(BRAND.ink),
    gray: rgb(BRAND.border),
    positive: rgb(BRAND.aqua),
    negative: rgb(BRAND.inkMuted),
    accent1: rgb(BRAND.aqua),
    accent2: rgb(BRAND.tealSoft),
    accent3: rgb(BRAND.aqua),
    accent4: rgb(BRAND.tealSoft),
  },
  darkIllustrationColor: {
    ...defaultTheme.darkIllustrationColor,
    primary: rgb(BRAND.teal),
    positive: rgb(BRAND.aqua),
    negative: rgb(BRAND.border),
    accent1: rgb(BRAND.aqua),
    accent2: rgb(BRAND.tealSoft),
    accent3: rgb(BRAND.aqua),
    accent4: rgb(BRAND.tealSoft),
  },
  fontFamily: {
    ...defaultTheme.fontFamily,
    display1: display,
    display2: display,
    display3: display,
    title1: display,
    title2: display,
    title3: display,
    title4: display,
    headline: body,
    body,
    label1: body,
    label2: body,
    caption: body,
    legal: body,
  },
  fontFamilyMono: {
    display1: mono,
    display2: mono,
    display3: mono,
    title1: mono,
    title2: mono,
    title3: mono,
    title4: mono,
    headline: mono,
    body: mono,
    label1: mono,
    label2: mono,
    caption: mono,
    legal: mono,
  },
};
