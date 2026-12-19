import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// MANIFEST.md is a one-line-per-file index; keep it from re-ratcheting past budget.
it('MANIFEST.md stays within its 120-line budget', () => {
  const lines = readFileSync(new URL('../MANIFEST.md', import.meta.url), 'utf8').trimEnd().split('\n');
  expect(lines.length).toBeLessThanOrEqual(120);
});
