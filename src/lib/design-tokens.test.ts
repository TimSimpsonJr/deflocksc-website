import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COLOR, VALUE, withAlpha } from './design-tokens';

const themeCss = readFileSync(fileURLToPath(new URL('../styles/theme.css', import.meta.url)), 'utf8');

function cssValue(name: string): string | undefined {
  const m = themeCss.match(new RegExp(`(?:^|[\\s;{])${name}:\\s*([^;]+);`));
  return m?.[1].replace(/\s+/g, ' ').trim();
}

const norm = (v: string | number) => {
  const s = String(v).toLowerCase().replace(/\s+/g, ' ').trim();
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((c) => c + c).join('')}`;
  // Unitless numbers compare numerically (0.5 == .5).
  return /^-?\d*\.?\d+$/.test(s) ? String(Number(s)) : s;
};

function check(name: string, value: string | number) {
  const css = cssValue(name);
  expect(css, `${name} is not declared in theme.css`).toBeDefined();
  expect(norm(value)).toBe(norm(css!));
}

describe('design-tokens.ts mirrors theme.css', () => {
  for (const [name, value] of Object.entries(COLOR)) it(`--color-${name}`, () => check(`--color-${name}`, value));
  for (const [name, value] of Object.entries(VALUE)) it(name, () => check(name, value));
});

describe('withAlpha', () => {
  it('converts a hex token to rgba', () => {
    expect(withAlpha('#ef4444', 0.45)).toBe('rgba(239, 68, 68, 0.45)');
  });
});
