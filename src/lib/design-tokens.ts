/**
 * Design-token values for contexts that cannot read CSS custom properties:
 * MapLibre paint expressions, the Satori OG-image renderer, sharp, and
 * <canvas> drawing. Every value MUST equal its declaration in
 * src/styles/theme.css; design-tokens.test.ts parses theme.css and fails on
 * any drift. Retheme by editing theme.css, then mirror the change here.
 *
 * COLOR: keys are the CSS variable names minus `--color-`.
 */
export const COLOR = {
  'base-100': '#171717',
  'base-300': '#0d0d0d',
  'base-content': '#e8e8e8',
  primary: '#dc2626',
  accent: '#fbbf24',
  'primary-hover': '#b91c1c',
  'primary-deep': '#991b1b',
  'primary-darkest': '#7f1d1d',
  'primary-bright': '#ef4444',
  'primary-pale': '#fca5a5',
  'surface-inset': '#111111',
  'fg-subtle': '#737373',
  'map-cluster-empty': '#3f3f46',
  'map-label-halo': '#450a0a',
  white: '#ffffff',
} as const;

/**
 * Non-colour values (font stacks, sizes, map paint widths/opacities…), keyed
 * by the full CSS custom-property name in theme.css. Numbers are unitless.
 */
export const VALUE = {
  // MapLibre: camera layer (cameras.ts)
  '--map-camera-dot-radius-min': 2,
  '--map-camera-dot-radius-mid': 4,
  '--map-camera-dot-radius-max': 6,
  '--map-camera-stroke-width': 1,
  // MapLibre: events layers (layers/events.ts)
  '--font-map-label': 'Noto Sans Regular',
  '--map-label-halo-width': 1.4,
  '--map-county-fill-opacity': 0.55,
  '--map-county-line-width': 1,
  '--map-county-line-opacity': 0.6,
  '--map-county-selected-width-min': 2,
  '--map-county-selected-width-max': 3,
  '--map-county-selected-opacity': 0.9,
  '--map-county-count-size': 13,
  '--map-city-dot-radius-min': 7,
  '--map-city-dot-radius-max': 13,
  '--map-city-dot-stroke-width': 2,
  '--map-city-dot-opacity': 0.95,
  '--map-city-dot-stroke-opacity': 0.9,
  '--map-city-label-size': 12,
  // Satori OG card (og-image.ts)
  '--font-og': 'Inter',
  '--font-weight-bold': 700,
  '--og-logo-size': 22,
  '--og-logo-tracking': '0.12em',
  '--og-title-size': 64,
  '--og-title-size-long': 48,
  '--og-title-leading': 1.2,
  '--og-brand-size': 24,
} as const satisfies Record<string, string | number>;

/** Read a VALUE as a number (for MapLibre/Satori numeric props). */
export function num(name: keyof typeof VALUE): number {
  return parseFloat(String(VALUE[name]));
}

export type ColorToken = keyof typeof COLOR;

/** `rgba()` string for a 6-digit hex token at the given alpha (0–1). */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
