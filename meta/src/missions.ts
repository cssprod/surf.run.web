// Daily missions (docs/economy.md section 7): dealt per local day from a
// seeded draw, only if reachable, started ones carried one day.
import { fnv1a32, rng } from '../../sim/src/hash';
import economy from '../data/economy.json';
import missionsJson from '../data/missions.json';
import { isUnlocked, starCount } from './stars';
import { LEVEL_IDS } from './catalog';
import { playerLevel } from './xp';
import type { MissionState, Save } from './types';

export type MissionGroup = 'collect' | 'skill' | 'journey';
export interface MissionDef {
  id: string; group: MissionGroup; text: string; stat: string; op: 'sum' | 'max'; goals: number[]; needs: string[];
}
export const MISSIONS: readonly MissionDef[] = missionsJson.missions as MissionDef[];
export const GROUPS: readonly MissionGroup[] = ['collect', 'skill', 'journey'];

export function missionDef(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}

/** Tier 0, 1 or 2 by player level (1 to 4, 5 to 11, 12 and up). */
export function tierFor(level: number): number {
  let t = 0;
  economy.missions.tierMinLevel.forEach((min, i) => { if (level >= min) t = i; });
  return t;
}

/** One `needs` entry: tube, leap, endless, daily, star or level:<id>. */
export function needMet(save: Save, need: string): boolean {
  switch (need) {
    case 'leap': return true; // Sunset Cove has one prompted leaping shark
    case 'tube': return isUnlocked(save, 'endless'); // Endless shows a tube in its first half minute
    case 'endless': return isUnlocked(save, 'endless');
    case 'daily': return isUnlocked(save, 'daily');
    case 'star': return LEVEL_IDS.some((id) => isUnlocked(save, id) && starCount(save.best[id]) < 3);
    default:
      if (need.startsWith('level:')) return isUnlocked(save, need.slice(6));
      return false; // unknown needs are never dealt
  }
}

/** Every need of the mission is met for this save. */
export function reachable(save: Save, def: MissionDef): boolean {
  return def.needs.every((n) => needMet(save, n));
}

function stateOf(def: MissionDef, tier: number): MissionState {
  return { id: def.id, goal: def.goals[Math.min(tier, def.goals.length - 1)]!, have: 0, done: false, carried: false };
}

/** Three missions for `day`, one per group, drawn with `fnv1a32('missions:' + day)` among the reachable ones. */
export function dealMissions(save: Save, day: string, exclude: readonly string[] = []): MissionState[] {
  const next = rng(fnv1a32('missions:' + day));
  const tier = tierFor(playerLevel(save.xp));
  const out: MissionState[] = [];
  for (const g of GROUPS) {
    const pool = MISSIONS.filter((m) => m.group === g && !exclude.includes(m.id) && reachable(save, m));
    const r = next(); // always drawn, so the other groups do not shift
    const pick = pool[Math.floor(r * pool.length)];
    if (pick) out.push(stateOf(pick, tier));
  }
  return out;
}

const started = (m: MissionState): boolean => m.have > 0 && !m.done;

/**
 * Missions for a new local day: those started but not finished yesterday stay
 * one more day as carried rows (already-carried ones are dropped), the three
 * new ones are dealt around them.
 */
export function rollMissions(save: Save, day: string): MissionState[] {
  const carried = save.daily.missions.filter((m) => started(m) && !m.carried).map((m) => ({ ...m, carried: true }));
  return [...dealMissions(save, day, carried.map((m) => m.id)), ...carried];
}

/** Adds one run's stats to every unfinished mission. Returns the new list and the ids finished by this run. */
export function progressMissions(missions: readonly MissionState[], stats: Record<string, number>): { missions: MissionState[]; finished: string[] } {
  const finished: string[] = [];
  const out = missions.map((m) => {
    if (m.done) return m;
    const def = missionDef(m.id);
    if (!def) return m;
    const v = stats[def.stat] ?? 0;
    const have = def.op === 'sum' ? m.have + v : Math.max(m.have, v);
    const done = have >= m.goal;
    if (done) finished.push(m.id);
    return { ...m, have: Math.min(have, m.goal), done };
  });
  return { missions: out, finished };
}

/** All of today's three (not carried) missions are done. */
export function setDone(missions: readonly MissionState[]): boolean {
  const today = missions.filter((m) => !m.carried);
  return today.length > 0 && today.every((m) => m.done);
}

/** The text shown on the mission row. */
export function missionText(m: MissionState): string {
  const def = missionDef(m.id);
  if (!def) return m.id;
  return def.text.replace('{n}', m.goal.toLocaleString('en-US')).replace('{km}', String(m.goal / 1000));
}

/**
 * The one free swap a day: replaces today's row `index` (not done, not
 * carried) with another reachable mission of the same group, seeded by the day.
 */
export function swapMission(save: Save, index: number, day: string): { ok: boolean; save: Save } {
  const d = save.daily;
  const m = d.missions[index];
  if (!m || m.done || m.carried || d.swapped || d.day !== day) return { ok: false, save };
  const def = missionDef(m.id);
  if (!def) return { ok: false, save };
  const taken = d.missions.map((x) => x.id);
  const pool = MISSIONS.filter((x) => x.group === def.group && !taken.includes(x.id) && reachable(save, x));
  if (!pool.length) return { ok: false, save };
  const pick = pool[Math.floor(rng(fnv1a32('swap:' + day))() * pool.length)]!;
  const missions = d.missions.map((x, i) => (i === index ? stateOf(pick, tierFor(playerLevel(save.xp))) : x));
  return { ok: true, save: { ...save, daily: { ...d, missions, swapped: true } } };
}
