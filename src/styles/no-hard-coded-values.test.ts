import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Guard: every design value lives in src/styles/theme.css (and its TS mirror
 * src/lib/design-tokens.ts). Anywhere else in src/ these fail:
 *
 *  1. hex colours, and rgb()/rgba()/hsl()/oklch() with literal channels;
 *  2. arbitrary-value utilities for design properties (text-[13px],
 *     tracking-[0.16em], max-w-[900px], z-[60], duration-[50ms],
 *     [text-shadow:…]). Layout geometry (w/h/inset/grid/spacing…) may still
 *     use arbitrary values; token-backed `utility-(--token)` syntax is fine;
 *  3. raw values for design properties in CSS (component <style> blocks,
 *     global.css, inline style="" attributes): colours, font families,
 *     sizes, line-heights, letter-spacing, weights, radii, border/outline
 *     widths, shadows, z-index, max-width, opacity, filters, durations and
 *     easings must come through var(--…).
 *
 * Not covered (not expressible as tokens, or layout geometry): @media
 * breakpoints (CSS can't put var() in a media query), padding/margin/gap/
 * width/height/position, SVG glyph geometry, and tint alphas written as a
 * token plus an alpha (bg-primary/8, color-mix(in srgb, var(--x) 8%, …)).
 * Comments are stripped first, so notes like "#a3a3a3 ≈ 7:1" are fine.
 */
const SRC = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILES = new Set(['styles/theme.css', 'lib/design-tokens.ts']);

/** Genuine exceptions: file (relative to src/), a substring of the hit, and why. */
// Empty: even <meta name="theme-color"> reads COLOR from design-tokens.ts.
// Add an entry with a reason rather than widening the checks.
const ALLOWLIST: { file: string; match: string; why: string }[] = [];

// ── file walk ──
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'content') walk(full, out); // markdown posts are content, not styling
    } else if (/\.(astro|css|ts)$/.test(name) && !/\.test\.ts$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

// ── 1. colours ──
const HEX = /(?<![&\w])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.]/g;

// ── 2. arbitrary-value utilities ──
// Prefixes whose arbitrary values are layout geometry, selectors or property
// lists, not design tokens.
const GEOMETRY_PREFIXES = new Set([
  'w', 'h', 'size', 'min-w', 'min-h', 'max-h', 'top', 'left', 'right', 'bottom',
  'inset', 'inset-x', 'inset-y', 'translate-x', 'translate-y', 'grid-cols', 'grid-rows',
  'col-span', 'row-span', 'aspect', 'basis', 'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr',
  'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'gap', 'gap-x', 'gap-y', 'space-x', 'space-y',
  'scroll-mt', 'transition', 'has', 'group-has', 'peer-has', 'data', 'aria', 'supports',
  'nth', 'content', 'columns', 'object',
]);
const ARBITRARY = /(?<![\w-])((?:[\w-]+:)*)(-?)([a-z][a-z0-9-]*?)-\[([^\]\s'"`]+)\]/g;
const ARBITRARY_PROP = /(?<![\w-])((?:[\w-]+:)*)\[([a-z-]+):([^\]\s'"`]+)\]/g;
const GEOMETRY_PROPS = new Set(['grid-template-columns', 'grid-template-rows', 'clip-path', 'mask-image']);

// ── 3. raw values in CSS declarations ──
const DESIGN_PROPS = [
  'color', 'background', 'background-color', 'background-image', 'border-color',
  'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color',
  'fill', 'stroke', 'outline', 'outline-color', 'outline-width', 'outline-offset',
  'text-decoration-color', 'caret-color', 'accent-color', 'scrollbar-color',
  'font', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-left-radius', 'border-bottom-right-radius',
  'border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'border-width',
  'box-shadow', 'text-shadow', 'z-index', 'max-width', 'opacity', 'filter', 'backdrop-filter',
  '-webkit-backdrop-filter', 'transition', 'transition-duration', 'transition-delay',
  'transition-timing-function', 'animation', 'animation-duration', 'animation-delay',
  'animation-timing-function',
];
const DECL = new RegExp(`(?<![\\w-])(${DESIGN_PROPS.join('|')})\\s*:\\s*([^;{}"]+?)\\s*(?:!important\\s*)?(?=;|}|"|$)`, 'gm');

/** Strip var(…) (nested-paren aware) so only literal parts remain. */
function stripVars(v: string): string {
  let out = '';
  for (let i = 0; i < v.length; i++) {
    if (v.startsWith('var(', i)) {
      let depth = 0;
      for (; i < v.length; i++) {
        if (v[i] === '(') depth++;
        else if (v[i] === ')' && --depth === 0) break;
      }
      out += ' VAR ';
    } else out += v[i];
  }
  return out;
}

const NAMED_COLOR = /\b(white|black|red|blue|green|yellow|orange|gray|grey|silver|gold|purple|pink)\b/;
const EASE_KEYWORD = /(?<![\w-])(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier)(?![\w-])/;

function rawValue(prop: string, value: string): boolean {
  let v = stripVars(value)
    // tints of a token: color-mix(in srgb, VAR 12%, transparent)
    .replace(/color-mix\(\s*in\s+\w+\s*,/g, ' ')
    .replace(/\d+(?:\.\d+)?%/g, (m) => (/color-mix|VAR/.test(value) ? ' ' : m))
    // multipliers on a var: calc(VAR * 2)
    .replace(/[*/]\s*-?\d*\.?\d+/g, ' ');
  if (NAMED_COLOR.test(v)) return true;
  if (/transition|animation/.test(prop) && EASE_KEYWORD.test(v)) return true;
  if (/opacity/.test(prop)) v = v.replace(/(?<![\d.])[01](?![\d.])/g, ' '); // on/off states
  if (/radius/.test(prop)) v = v.replace(/\b50%|\b9999px/g, ' '); // circle / pill geometry
  v = v.replace(/(?<![\w.-])0(?![\w.])/g, ' '); // zero resets
  return /\d/.test(v);
}

function cssScopes(file: string, code: string): string[] {
  if (file.endsWith('.css')) return [code];
  const scopes: string[] = [];
  for (const m of code.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) scopes.push(m[1]);
  for (const m of code.matchAll(/\bstyle=(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\})/g)) scopes.push(m[1] ?? m[2] ?? m[3]);
  return scopes;
}

export function violations(file: string, source: string): string[] {
  const code = stripComments(source);
  const hits: string[] = [];
  for (const m of code.matchAll(HEX)) hits.push(`hex colour ${m[0]}`);
  for (const m of code.matchAll(COLOR_FN)) hits.push(`literal colour ${m[0]}…`);
  if (!file.endsWith('.css')) {
    for (const m of code.matchAll(ARBITRARY)) {
      const prefix = m[3];
      if (!GEOMETRY_PREFIXES.has(prefix)) hits.push(`arbitrary utility ${m[0].trim()}`);
    }
    // .ts files only build class strings; `[out:json]`-style text there is not CSS.
    for (const m of file.endsWith(".astro") ? code.matchAll(ARBITRARY_PROP) : []) {
      if (!GEOMETRY_PROPS.has(m[2])) hits.push(`arbitrary property [${m[2]}:${m[3]}]`);
    }
  }
  for (const scope of cssScopes(file, code)) {
    for (const m of scope.matchAll(DECL)) {
      if (rawValue(m[1], m[2])) hits.push(`raw ${m[1]}: ${m[2].trim()}`);
    }
  }
  return hits.filter((h) => !ALLOWLIST.some((a) => a.file === file && h.includes(a.match)));
}

describe('no hard-coded design values outside theme.css', () => {
  const files = walk(SRC)
    .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
    .filter((f) => !TOKEN_FILES.has(f));

  it('scans a real file set', () => {
    expect(files.length).toBeGreaterThan(40);
  });

  for (const file of files) {
    it(file, () => {
      const hits = violations(file, readFileSync(path.join(SRC, file), 'utf8'));
      expect(hits, `src/${file}: move these values into theme.css tokens`).toEqual([]);
    });
  }
});

describe('guard self-check', () => {
  it('flags each category and passes tokenised code', () => {
    const bad = `<meta name="theme-color" content="#171717" /><div class="text-[13px] tracking-[0.16em] max-w-[900px] z-[60] [text-shadow:0_1px_2px_red]"></div>
<style>.a { color: #fff; font-size: 12px; transition: color 0.2s ease; border: 1px solid var(--x); z-index: 3; }</style>`;
    const hits = violations('x.astro', bad);
    for (const s of ['#171717', 'text-[13px]', 'tracking-[0.16em]', 'max-w-[900px]', 'z-[60]', 'text-shadow', '#fff', 'font-size', 'transition', 'border', 'z-index']) {
      expect(hits.join('\n')).toContain(s);
    }
    const good = `<div class="w-[5px] grid-cols-[280px_1fr] z-(--z-modal) text-fg-muted bg-primary/8 has-[:checked]:bg-base-200"></div>
<style>.a { color: var(--color-fg-muted); border: var(--border-width) solid var(--color-hairline); opacity: 0; border-radius: 50%;
background: color-mix(in srgb, var(--color-primary) 8%, transparent); transition-delay: calc(var(--reveal-stagger) * 2); }</style>`;
    expect(violations('x.astro', good)).toEqual([]);
  });
});
