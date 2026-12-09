// The one "next goal" line of the results screen (docs/economy.md section 10),
// chosen in this order: an item now affordable; a star within 15%; a mission
// within 20%; a rival within 10%; the next trick unlock.
import economy from '../data/economy.json';
import { CATALOG } from './catalog';
import { missionDef, missionText } from './missions';
import { cpuEntries, ENDLESS_BOARD, levelBoard, RIVALS } from './leaderboard';
import { nextPrice, unlockMet } from './shop';
import { STAR } from './stars';
import { nextTrick, playerLevel } from './xp';
import type { NextGoal, RivalTable, RunSummary, Save } from './types';

const G = economy.goal;
const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US');

/** `before` is the save before the run was settled, `after` the settled save. */
export function nextGoal(before: Save, after: Save, s: RunSummary, rivals: RivalTable = RIVALS): NextGoal | null {
  // 1. an item the run made affordable (cheapest first)
  let item: { id: string; name: string; coins: number } | null = null;
  for (const e of CATALOG) {
    const p = nextPrice(after, e);
    if (!p || p.gems > 0 || p.coins <= 0 || !unlockMet(after, e)) continue;
    if (p.coins > before.coins && p.coins <= after.coins && (!item || p.coins < item.coins)) item = { id: e.id, name: e.name, coins: p.coins };
  }
  if (item) return { kind: 'item', ref: item.id, text: `You can buy ${item.name} now` };

  // 2. the Trophy star within 15% of par on this level
  if (s.mode === 'level' && s.par > 0) {
    const b = after.best[s.level];
    if (b && !(b.stars & STAR.trophy) && b.score >= (1 - G.starWithin) * s.par) {
      return { kind: 'star', ref: s.level, text: `Score ${fmt(b.score)} of ${fmt(s.par)} for the Trophy star` };
    }
  }

  // 3. a mission within 20%
  const m = after.daily.missions.find((x) => !x.done && missionDef(x.id) && x.have >= (1 - G.missionWithin) * x.goal);
  if (m) return { kind: 'mission', ref: m.id, text: `Almost there: ${missionText(m)}` };

  // 4. the next rival above the player's best, within 10%
  const key = s.mode === 'level' ? levelBoard(s.level) : s.mode === 'endless' ? ENDLESS_BOARD : '';
  const best = s.mode === 'level' ? after.best[s.level]?.score ?? 0 : s.mode === 'endless' ? after.best.endless?.score ?? 0 : 0;
  if (key && best > 0) {
    const above = cpuEntries(key, rivals).filter((r) => r.score > best).sort((a, b) => a.score - b.score)[0];
    if (above && best >= (1 - G.rivalWithin) * above.score) {
      return { kind: 'rival', ref: above.name, text: `${fmt(above.score - best)} more to pass ${above.name} (CPU)` };
    }
  }

  // 5. the next trick
  const t = nextTrick(playerLevel(after.xp));
  if (t) return { kind: 'trick', ref: t.name, text: `Level ${t.level} unlocks ${t.name}` };
  return null;
}
