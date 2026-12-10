/**
 * Design-token values for contexts that cannot read CSS custom properties:
 * MapLibre paint expressions, the Satori OG-image renderer, sharp, and
 * <canvas> drawing. Keys are the CSS variable names minus `--color-`; every
 * value MUST equal the declaration in src/styles/global.css (the daisyUI
 * `deflock` theme or the @theme static block). design-tokens.test.ts parses
 * global.css and fails on any drift, so change a value there first, then here.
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

export type ColorToken = keyof typeof COLOR;

/** `rgba()` string for a 6-digit hex token at the given alpha (0–1). */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
