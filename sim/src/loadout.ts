// Boards, upgrades, trick level and player level (sim-spec section 12).
// Built in WP0 because STOCK is a module-level value; WP1 owns this file.
import { BOARDS, DEFAULT_TUNING, TRICKS, UPGRADES, type Board, type Tuning } from './types';

/**
 * The run's tuning: a copy of `t` with the board's multipliers, every upgrade
 * in `upgrades` (id -> level; ids not in upgrades.json, such as the meta-only
 * `up.coin`, are ignored) set to its value for that level, `trickLevel` and
 * `grabIndex`. Knows nothing about game modes.
 */
export function applyLoadout(
  t: Tuning, board: Board, upgrades: Record<string, number>, playerLevel: number, grabIndex: number,
): Tuning {
  const out: Tuning = {
    ...t,
    steerSpeed: t.steerSpeed * board.turn,
    landToleranceDeg: t.landToleranceDeg * board.land,
    jumpVy: t.jumpVy * board.pop,
    lipVy: t.lipVy * board.pop,
    rampVy: t.rampVy * board.pop,
    ventVy: t.ventVy * board.pop,
  };
  const rec = out as unknown as Record<string, number>;
  for (const up of UPGRADES) {
    const level = upgrades[up.id] ?? 0;
    if (level <= 0) continue;
    for (const key of Object.keys(up.keys)) {
      const values = up.keys[key]!;
      rec[key] = values[Math.min(level, values.length) - 1]!;
    }
  }
  out.trickLevel = playerLevel;
  out.grabIndex = grabIndex;
  return out;
}

/** The Daily Challenge loadout: first board, no upgrades, trickLevel 3, grab 1, no revive. */
export const STOCK: Tuning = Object.freeze({ ...applyLoadout(DEFAULT_TUNING, BOARDS[0]!, {}, 3, 1), reviveMax: 0 });

/** Player level from lifetime xp: `1 + floor(sqrt(max(0, xp) / xpPerLevel))`. Outside step. */
export function playerLevel(xp: number): number {
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / TRICKS.xpPerLevel));
}

/** Lifetime xp needed for `level`: `xpPerLevel * (level - 1)^2`. */
export function xpForLevel(level: number): number {
  return TRICKS.xpPerLevel * (level - 1) * (level - 1);
}
