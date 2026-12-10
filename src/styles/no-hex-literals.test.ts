import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Guard: colours live in src/styles/global.css (CSS tokens) and
 * src/lib/design-tokens.ts (mirror for MapLibre/Satori/canvas). Any other hex
 * literal in src/ markup, styles or scripts fails here. Use a token utility
 * (bg-primary, text-fg-muted, border-hairline…), var(--color-…), or COLOR.x.
 * Comments are stripped first, so contrast notes like "#a3a3a3 ≈ 7:1" are fine.
 */
const SRC = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILES = new Set(['styles/global.css', 'lib/design-tokens.ts']);

/** Genuine exceptions: `file` relative to src/, exact literal, and why. */
const ALLOWLIST: { file: string; literal: string; why: string }[] = [
  {
    file: 'layouts/Base.astro',
    literal: '#171717',
    why: '<meta name="theme-color"> is read by the browser UI, not CSS, so it cannot take var(); mirrors --color-base-100',
  },
];

// (?<![&\w]) skips HTML entities like &#123; and identifiers ending in '#'.
const HEX = /(?<![&\w])#[0-9a-fA-F]{3,8}\b/g;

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
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

describe('no hex colour literals outside the token files', () => {
  const files = walk(SRC)
    .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
    .filter((f) => !TOKEN_FILES.has(f));

  it('scans a real file set', () => {
    expect(files.length).toBeGreaterThan(40);
  });

  for (const file of files) {
    it(file, () => {
      const code = stripComments(readFileSync(path.join(SRC, file), 'utf8'));
      const hits = [...code.matchAll(HEX)]
        .map((m) => m[0])
        .filter((lit) => [4, 5, 7, 9].includes(lit.length)) // #rgb #rgba #rrggbb #rrggbbaa
        .filter((lit) => !ALLOWLIST.some((a) => a.file === file && a.literal === lit));
      expect(hits, `hex literals in src/${file}: use a token from global.css`).toEqual([]);
    });
  }
});
