// Campaign pattern guardrails: reward routes must remain readable in continuous surf space.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';

const HARD_HAZARDS = new Set(['rock', 'coral', 'ice', 'surfer', 'jetski']);
const SOFT_HAZARDS = new Set(['kelp', 'jelly']);
const HAZARDS = new Set([...HARD_HAZARDS, ...SOFT_HAZARDS]);

describe('campaign obstacle and reward patterns', () => {
  it('keeps ordinary ground rewards out of exact hazard positions', () => {
    const overlaps: string[] = [];
    for (const level of ALL_LEVELS) {
      for (const chunk of level.chunks) {
        for (const reward of chunk.items) {
          if (reward.air || !['dollar', 'pearl', 'wax', 'foil', 'magnet', 'nitro'].includes(reward.t)) continue;
          const hazard = chunk.items.find((item) =>
            HAZARDS.has(item.t) && item.s === reward.s && item.x === reward.x,
          );
          if (hazard) overlaps.push(`${level.id}/${chunk.id}: ${reward.t} at (${reward.s}, ${reward.x}) overlaps ${hazard.t}`);
        }
      }
    }
    expect(overlaps).toEqual([]);
  });

  it('Lava Run breaks up the repeated centre-rock / centre-coin bait line', () => {
    const level = ALL_LEVELS.find((entry) => entry.id === 'lava-tubes')!;
    const chunk = level.chunks.find((entry) => entry.id === 'lava-run')!;
    const legacyCoins = chunk.items.filter((item) =>
      !item.add && item.t === 'dollar' && item.s >= 28 && item.s <= 88,
    );
    expect(legacyCoins).toHaveLength(13);
    expect(legacyCoins.every((item) => item.x === -0.45)).toBe(true);

    const expectedRocks = new Map([[30, -0.018], [42, -0.018], [54, -0.018], [78, -0.018]]);
    for (const [s, x] of expectedRocks) {
      const rock = chunk.items.find((item) => !item.add && item.t === 'rock' && item.s === s);
      expect(rock?.x, `legacy rock at s=${s}`).toBe(x);
    }
  });

  it('keeps campaign item positions authored as continuous wave-face coordinates', () => {
    const positions = ALL_LEVELS.flatMap((level) => level.chunks.flatMap((chunk) => chunk.items.map((item) => item.x)));
    expect(positions.length).toBeGreaterThan(0);
    expect(positions.every((x) => Number.isFinite(x) && x >= -1 && x <= 1)).toBe(true);
    // The authored layouts intentionally use fractional positions, not fixed runner lanes.
    expect(positions.some((x) => ![-1, 0, 1].includes(x))).toBe(true);
  });
});
