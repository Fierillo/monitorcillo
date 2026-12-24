/**
 * Single source of truth for every color in Monitorcillo.
 * UI and semantic tokens are mirrored in the `@theme` block of `src/app/globals.css`
 * (guarded by `src/tests/theme-colors.test.ts`); charts, SVG and inline styles import them from here.
 */

/** Site chrome: backgrounds, frames, headings and body text. */
export const UI_COLORS = {
    imperialGold: '#C9A44C',
    imperialGoldLight: '#E3C77A',
    imperialBlue: '#101C33',
    imperialNight: '#0B1426',
    imperialCyan: '#7FA7C4',
    imperialIvory: '#E8E2D0',
    white: '#FFFFFF',
    black: '#000000',
    feedbackField: '#000D2A',
} as const;

/** Meaning-bearing colors: trends, statuses and de-emphasised elements. */
export const SEMANTIC_COLORS = {
    positive: '#22C55E',
    negative: '#EF4444',
    negativeStrong: '#9F0712',
    warning: '#F59E0B',
    muted: '#94A3B8',
} as const;

const { white, black } = UI_COLORS;
const { negative, muted } = SEMANTIC_COLORS;

/** Fixed ordered palette for chart series; charts pick named entries so a series keeps its color. */
export const SERIES_PALETTE = {
    goldDark: '#C99F00',
    goldBright: '#FFE66D',
    goldVivid: '#FFCC33',
    sky: '#38BDF8',
    skyLight: '#7DD3FC',
    skyPale: '#A7C8E3',
    skyFaint: '#D6E7F3',
    skySoft: '#9CCBEA',
    blueSoft: '#60A5FA',
    blue: '#438FC7',
    blueLight: '#81BEF7',
    blueBright: '#2E64FE',
    blueDeep: '#1D4ED8',
    blueDark: '#0055AA',
    blueMid: '#0284C7',
    blueRoyal: '#2563EB',
    indigo: '#818CF8',
    periwinkle: '#8888CC',
    violet: '#8B5CF6',
    purple: '#A855F7',
    purpleDeep: '#7C3AED',
    purpleMuted: '#7952B3',
    purpleTooltip: '#9B59B6',
    pink: '#EC4899',
    greenLight: '#4ADE80',
    greenPale: '#86EFAC',
    greenMuted: '#44AA66',
    greenDark: '#2F7D16',
    greenDeep: '#4D7C0F',
    greenBright: '#31B404',
    lime: '#84CC16',
    limeLight: '#A3E635',
    limePale: '#D9F99D',
    limeSoft: '#90BD80',
    limeFaint: '#D2DFA9',
    olive: '#A3BE57',
    teal: '#14B8A6',
    yellow: '#FACC15',
    yellowDark: '#EAB308',
    amberLight: '#FBBF24',
    orange: '#F97316',
    redLight: '#F87171',
    redPale: '#FCA5A5',
    redSoft: '#FF8A80',
    redMuted: '#CC4444',
    redDark: '#DC2626',
    redDeep: '#B91C1C',
    rose: '#FB7185',
    slateDark: '#64748B',
    grey: '#94A3B8',
    white,
    nearWhite: '#F8FAFC',
    black,
} as const;

/** Presidential terms in the ICG comparison (party colors). */
export const MANDATE_COLORS = {
    celeste: SERIES_PALETTE.sky,
    radical: negative,
    amarillo: SERIES_PALETTE.yellow,
    violeta: SERIES_PALETTE.purple,
    menemSecondary: SERIES_PALETTE.nearWhite,
    duhaldeSecondary: SERIES_PALETTE.slateDark,
    kirchnerSecondary: SERIES_PALETTE.blueDeep,
    cristina1Secondary: SERIES_PALETTE.pink,
    cristina2Secondary: SERIES_PALETTE.purpleDeep,
    albertoSecondary: white,
} as const;

/** Rutas nacionales map: concession stage and pavement condition. */
export const ROUTE_STATUS_COLORS = {
    good: SERIES_PALETTE.greenLight,
    pending: SERIES_PALETTE.amberLight,
    unassigned: SERIES_PALETTE.sky,
    bad: SERIES_PALETTE.redLight,
    noData: muted,
} as const;

/** Rutas nacionales map: one color per concession company, assigned in this order. */
export const COMPANY_PALETTE = [
    '#FF595E', '#FF924C', '#FFCA3A', '#8AC926', '#2EC4B6', '#1982C4', '#6A4C93', '#FF70A6',
    '#00BBF9', '#9B5DE5', '#F15BB5', '#00F5D4', '#C77DFF', '#FF9F1C', '#80FFDB',
] as const;

/** Rutas nacionales map chrome. */
export const MAP_COLORS = {
    outlineFill: '#0B2A66',
    routeGap: '#020617',
    markerInk: '#111827',
    shareOutline: black,
    pickedGlow: white,
} as const;

/** Neutral greys and dark surfaces outside the imperial chrome. */
export const NEUTRAL_COLORS = {
    dimmed: '#666666',
} as const;

/** `#RRGGBB` with an alpha channel, as `rgba(r, g, b, a)`. */
export function withAlpha(color: string, alpha: number): string {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
