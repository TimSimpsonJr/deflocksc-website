import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COLOR, withAlpha } from './design-tokens';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const globalCss = read('../styles/global.css');
// Tailwind's own defaults (e.g. --color-white) back tokens global.css doesn't redeclare.
const tailwindTheme = read('../../node_modules/tailwindcss/theme.css');

function cssValue(css: string, name: string): string | undefined {
  const m = css.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
  return m?.[1].trim();
}

const norm = (v: string) => {
  const s = v.toLowerCase();
  return /^#[0-9a-f]{3}$/.test(s) ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : s;
};

describe('design-tokens.ts mirrors global.css', () => {
  for (const [name, value] of Object.entries(COLOR)) {
    it(`--color-${name}`, () => {
      const css = cssValue(globalCss, name) ?? cssValue(tailwindTheme, name);
      expect(css, `--color-${name} is not declared in global.css or Tailwind's theme`).toBeDefined();
      expect(norm(value)).toBe(norm(css!));
    });
  }
});

describe('withAlpha', () => {
  it('converts a hex token to rgba', () => {
    expect(withAlpha('#ef4444', 0.45)).toBe('rgba(239, 68, 68, 0.45)');
  });
});
