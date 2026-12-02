export const BRAND_NAME = 'Borderline' as const;

export const BRAND_TAGLINE = 'Learn the map by its edges.' as const;

export const BRAND_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' as const;

export const BRAND_FONT_WEIGHTS = {
  regular: 400,
  semibold: 600,
} as const;

export const BRAND_WORDMARK_STYLE = {
  fontFamily: BRAND_FONT_FAMILY,
  fontWeight: BRAND_FONT_WEIGHTS.semibold,
  letterSpacing: '-0.01em',
} as const;

export const BRAND_MARK_GEOMETRY = {
  viewBox: '0 0 512 512',
  tileViewBox: '112 112 288 288',
  tile: {
    x: 112,
    y: 112,
    width: 288,
    height: 288,
    rx: 44,
  },
  borderPolyline: [
    [270, 112],
    [238, 200],
    [284, 262],
    [246, 330],
    [272, 400],
  ] as const,
  gapPx: 10,
  faviconGapPx: 32,
  clearSpaceRatio: 0.25,
  minSizePx: 16,
  maskableScale: 0.75,
  pieceAPath:
    'M112 112L264.7 112L233.3 198.3A5 5 0 0 0 234 203L278.1 262.4L241.6 327.6A5 5 0 0 0 241.3 331.7L266.7 400L112 400Z',
  pieceBPath:
    'M275.3 112L243.6 199.2L288 259A5 5 0 0 1 288.4 264.4L251.5 330.4L277.3 400L400 400L400 112Z',
} as const;

export const BRAND_COLORS = {
  light: {
    bg: '#F6F3EE',
    surface: '#FBF9F5',
    surfaceMuted: '#EFEAE1',
    text: '#2B2A28',
    textMuted: '#7A766F',
    border: '#E3DED5',
    accent: '#5E7FA3',
    accentText: '#FBF9F5',
    tileBg: '#ECE7DD',
    mapShape: '#A9BBD0',
    mapShapeAlt: '#C5D2E1',
    mapStroke: '#FBF9F5',
    stateCorrect: '#8FB996',
    stateWrong: '#D98C8C',
    markBackground: '#F6F3EE',
    markPieceA: '#5E7FA3',
    markPieceB: '#C5D2E1',
  },
  dark: {
    bg: '#1D1C1A',
    surface: '#252321',
    surfaceMuted: '#2E2B28',
    text: '#ECE8E1',
    textMuted: '#9A958C',
    border: '#36332F',
    accent: '#8FADD1',
    accentText: '#1D1C1A',
    tileBg: '#2E2C29',
    mapShape: '#6F86A3',
    mapShapeAlt: '#55677D',
    mapStroke: '#252321',
    stateCorrect: '#5E8A66',
    stateWrong: '#A66666',
    markBackground: '#1D1C1A',
    markPieceA: '#8FADD1',
    markPieceB: '#55677D',
  },
  monochrome: '#000000',
} as const;

export const ALLOWED_BRAND_HEX_COLORS = new Set<string>([
  '#F6F3EE',
  '#5E7FA3',
  '#C5D2E1',
  '#1D1C1A',
  '#8FADD1',
  '#55677D',
]);
