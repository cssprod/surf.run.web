import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../src/', import.meta.url);

describe('meta/ is pure', () => {
  it('no clock, random, storage or DOM in meta/src', () => {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const code = readFileSync(new URL(f, dir), 'utf8').split('\n').filter((l) => !/^(\/\/|\/\*|\*)/.test(l.trim())).join('\n');
      expect(code, f).not.toMatch(/\bDate\b|Math\.random|localStorage|sessionStorage|performance\.|\bwindow\.|\bdocument\.|crypto\./);
    }
  });
});
