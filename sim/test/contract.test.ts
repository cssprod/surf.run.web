// The frozen contract of WP0: tuning keys, data files, hash, loadout.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOARDS, DEFAULT_TUNING as T, STOCK, TRICKS, UPGRADES, applyLoadout, fnv1a32, hex8, playerLevel, rng, xpForLevel,
} from '../src/index';

const spec = fs.readFileSync(path.resolve(__dirname, '../../handoff/sim-spec.md'), 'utf8');

describe('tuning.json', () => {
  it('has exactly the keys and starting values of sim-spec section 14', () => {
    const sec = spec.slice(spec.indexOf('## 14.'), spec.indexOf('## 15.'));
    const want: Record<string, number> = {};
    for (const line of sec.split('\n')) {
      const m = /^- [A-Za-z ]+[^:]*: `([^`]+)`/.exec(line);
      if (!m || line.startsWith('- Removed') || line.startsWith('- Fixed')) continue;
      for (const part of m[1]!.replace(/\([^)]*\)/g, '').split(',')) {
        const [k, v] = part.trim().split(/\s+/);
        expect(k! in want, `duplicate ${k}`).toBe(false);
        want[k!] = Number(v);
      }
    }
    expect(Object.keys(want).length).toBe(153);
    expect(T).toEqual(want);
    expect(Object.keys(T)).toEqual(Object.keys(want));
  });
  it('every value is a number', () => {
    for (const v of Object.values(T)) expect(typeof v).toBe('number');
  });
});

describe('data files', () => {
  it('six boards, sidegrades (stats sum 3.05 to 3.2), 17,500 coins in all, Longboard free and first', () => {
    expect(BOARDS.map((b) => b.id)).toEqual(['longboard', 'shortboard', 'fish', 'twinfin', 'gun', 'trickster']);
    expect(BOARDS[0]!.price).toBe(0);
    expect(BOARDS.reduce((n, b) => n + b.price, 0)).toBe(17500);
    for (const b of BOARDS) {
      const sum = b.turn + b.land + b.pop;
      expect(sum).toBeGreaterThanOrEqual(3.05 - 1e-9);
      expect(sum).toBeLessThanOrEqual(3.2 + 1e-9);
    }
  });
  it('upgrades change only tuning keys, with one value per price', () => {
    expect(UPGRADES.map((u) => u.id)).toEqual(['up.magnet', 'up.rocket', 'up.hover', 'up.wax', 'up.headstart']);
    for (const u of UPGRADES) {
      for (const [k, vals] of Object.entries(u.keys)) {
        expect(k in T).toBe(true);
        expect(vals.length).toBe(u.prices.length);
      }
    }
    const total = UPGRADES.reduce((n, u) => n + u.prices.reduce((m, p) => m + p, 0), 0);
    expect(total).toBe(9000 * 3 + 6800 + 5100);
  });
  it('trick unlocks at 1, 2, 3, 5, 8, 12, 16, 20', () => {
    expect(TRICKS.xpPerLevel).toBe(4000);
    expect([TRICKS.spin.score, TRICKS.flip.score, TRICKS.flip.level]).toEqual([200, 300, 3]);
    expect([TRICKS.front.name, TRICKS.front.score, TRICKS.front.level]).toEqual(['Front Flip', 300, 3]);
    expect(TRICKS.grabs.map((g) => g.level)).toEqual([1, 2, 5, 8, 12, 16, 20]);
    expect(TRICKS.grabs.map((g) => g.mult)).toEqual([1, 1.3, 1.6, 1.9, 2.2, 2.5, 3]);
  });
});

describe('loadout (sim-spec 12)', () => {
  it('applies board multipliers, upgrade values, trick level and grab', () => {
    const fish = BOARDS.find((b) => b.id === 'fish')!;
    const t = applyLoadout(T, fish, { 'up.wax': 3, 'up.headstart': 2, 'up.coin': 4, 'up.magnet': 0 }, 7, 2);
    expect(t.steerSpeed).toBe(T.steerSpeed * fish.turn);
    expect(t.landToleranceDeg).toBe(T.landToleranceDeg * fish.land);
    expect([t.jumpVy, t.lipVy, t.rampVy, t.ventVy]).toEqual([T.jumpVy, T.lipVy, T.rampVy, T.ventVy].map((v) => v * fish.pop));
    expect([t.startShields, t.shieldMax, t.startDist, t.headStartTime]).toEqual([2, 2, 2000, 3]);
    expect(t.magnetTime).toBe(T.magnetTime);
    expect([t.trickLevel, t.grabIndex]).toEqual([7, 2]);
    expect(T.steerSpeed).toBe(15); // the default is not touched
  });
  it('STOCK is Longboard, no upgrades, trickLevel 3, grab 1, no revive', () => {
    expect(STOCK.steerSpeed).toBe(T.steerSpeed * 0.9);
    expect(STOCK.landToleranceDeg).toBeCloseTo(58.5, 12);
    expect([STOCK.trickLevel, STOCK.grabIndex, STOCK.reviveMax, STOCK.startDist]).toEqual([3, 1, 0, 0]);
  });
  it('player level from xp', () => {
    expect(playerLevel(0)).toBe(1);
    expect(playerLevel(3999)).toBe(1);
    expect(playerLevel(4000)).toBe(2);
    for (let n = 1; n <= 30; n++) {
      expect(playerLevel(xpForLevel(n))).toBe(n);
      if (n > 1) expect(playerLevel(xpForLevel(n) - 1)).toBe(n - 1);
    }
  });
});

describe('hash and generator (sim-spec 11)', () => {
  it('fnv1a32 matches the reference vectors', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
    expect(hex8(fnv1a32('a'))).toBe('e40c292c');
    expect(hex8(5)).toBe('00000005');
  });
  it('rng is seeded, deterministic and in [0, 1)', () => {
    const a = rng(1234);
    const b = rng(1234);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(rng(1)()).not.toBe(rng(2)());
  });
});
