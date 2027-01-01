import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * WCAG contrast for the fg/bg token pairs the site relies on, computed from
 * theme.css. A retheme that drops one of these below its threshold fails CI.
 * Component comments name these pairs by token instead of quoting values.
 * Text pairs need 4.5:1 (AA, small text); non-text UI parts need 3:1 (1.4.11).
 */
const theme = readFileSync(fileURLToPath(new URL('./theme.css', import.meta.url)), 'utf8');

function token(name: string, seen = new Set<string>()): string {
  if (seen.has(name)) throw new Error(`cycle at --color-${name}`);
  seen.add(name);
  const m = theme.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`--color-${name} not in theme.css`);
  const v = m[1].trim();
  const ref = v.match(/^var\(--color-([\w-]+)\)$/);
  return ref ? token(ref[1], seen) : v;
}

function rgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`contrast test needs an opaque hex token, got ${hex}`);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(token(fg)), luminance(token(bg))].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const AA = 4.5;
const UI = 3;

/** [fg token, bg token, minimum ratio, where it matters] */
const PAIRS: [string, string, number, string][] = [
  ['base-content', 'base-100', AA, 'body text, inputs, calendar'],
  ['base-content', 'base-200', AA, 'cards, menus'],
  ['fg-muted', 'base-100', AA, 'muted small text (impact band captions)'],
  ['fg-muted', 'base-200', AA, 'event meta, inactive events tabs, type line'],
  ['fg-dim', 'base-100', AA, 'asks stat citation'],
  ['fg-dim', 'base-200', AA, 'county/segment counts in the events menus'],
  ['primary-bright', 'base-100', AA, 'red glyphs and links on the page (map stat, carousel, toolkit cards)'],
  ['primary-light', 'neutral', AA, 'event date in the map popup'],
  ['accent', 'base-200', AA, 'meetup type label'],
  ['success-bright', 'base-200', AA, 'public-event type label'],
  ['council', 'base-200', AA, 'council-meeting type label'],
  ['base-content', 'line', AA, 'active events-tab pill text'],
  ['primary-content', 'primary', AA, 'text on red buttons'],
  ['accent-content', 'accent', AA, 'text on amber fills'],
  ['accent', 'base-200', UI, 'amber focus ring on the dark tray'],
];

describe('theme.css contrast (WCAG)', () => {
  for (const [fg, bg, min, where] of PAIRS) {
    it(`${fg} on ${bg} ≥ ${min}:1 — ${where}`, () => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  }
  it('computes a known ratio', () => {
    expect(contrast('white', 'black')).toBeCloseTo(21, 5);
  });
});
