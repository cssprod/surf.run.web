import { describe, expect, it } from 'vitest';
import { addDays } from '../src/days';
import { openDay } from '../src/daily';
import { dealMissions, MISSIONS, missionDef, missionText, progressMissions, reachable, rollMissions, swapMission, tierFor } from '../src/missions';
import { defaultSave } from '../src/save';
import { CAMPAIGN_IDS, LEVEL_IDS } from '../src/catalog';
import { isUnlocked } from '../src/stars';
import { xpForLevel } from '../src/xp';
import type { Save } from '../src/types';

/** The run mode a mission needs to be completed, and whether that mode is open for this save. */
function completable(save: Save, id: string): boolean {
  const def = missionDef(id)!;
  if (def.needs.includes('endless') || def.needs.includes('tube')) return isUnlocked(save, 'endless');
  if (def.needs.includes('daily')) return isUnlocked(save, 'daily');
  if (def.needs.includes('star')) return LEVEL_IDS.some((l) => isUnlocked(save, l) && (save.best[l]?.stars ?? 0) !== 7);
  return true; // pickups, tricks, near misses, distance, combo, lips, sharks (Sunset Cove has one), a hitless Sunset Cove
}

/** Every unlock state: fresh, after the first run, each campaign level done in turn, all stars. */
function unlockStates(): Save[] {
  const out: Save[] = [];
  let s = defaultSave();
  out.push(s);
  s = { ...s, runs: 1 };
  out.push(s);
  for (const id of CAMPAIGN_IDS) {
    s = { ...s, best: { ...s.best, [id]: { score: 1, dist: 1, done: true, stars: 1, gemMask: 0 } } };
    out.push(s);
  }
  const all: Save = { ...s, best: Object.fromEntries(LEVEL_IDS.map((id) => [id, { score: 1, dist: 1, done: true, stars: 7, gemMask: 63 }])) };
  out.push(all);
  out.push({ ...all, xp: xpForLevel(12) });
  return out;
}

describe('missions', () => {
  it('tiers by player level 1-4, 5-11, 12+', () => {
    expect([1, 4, 5, 11, 12, 30].map(tierFor)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('a fresh save before the first run gets no tube, Endless or Daily missions', () => {
    const fresh = defaultSave();
    for (let d = 0; d < 60; d++) {
      const dealt = dealMissions(fresh, addDays('2027-01-01', d));
      expect(dealt).toHaveLength(3);
      for (const m of dealt) expect(missionDef(m.id)!.needs.filter((n) => ['tube', 'endless', 'daily'].includes(n))).toEqual([]);
    }
  });

  it('every mission dealt in every unlock state can be completed', () => {
    for (const s of unlockStates()) {
      for (let d = 0; d < 40; d++) {
        const dealt = dealMissions(s, addDays('2027-01-01', d));
        expect(new Set(dealt.map((m) => missionDef(m.id)!.group))).toEqual(new Set(['collect', 'skill', 'journey']));
        for (const m of dealt) {
          expect(reachable(s, missionDef(m.id)!)).toBe(true);
          expect(completable(s, m.id)).toBe(true);
        }
      }
    }
    // the star mission is never dealt once every star is earned
    const all = unlockStates().at(-1)!;
    expect(reachable(all, missionDef('star')!)).toBe(false);
  });

  it('the deal is a function of the day only (same day, same missions)', () => {
    const s = { ...defaultSave(), runs: 3 };
    expect(dealMissions(s, '2027-02-02')).toEqual(dealMissions(s, '2027-02-02'));
    const days = new Set(Array.from({ length: 20 }, (_, i) => dealMissions(s, addDays('2027-02-01', i)).map((m) => m.id).join()));
    expect(days.size).toBeGreaterThan(5);
  });

  it('goals follow the tier', () => {
    const s = { ...defaultSave(), xp: xpForLevel(12) };
    for (const m of dealMissions(s, '2027-01-05')) expect(m.goal).toBe(missionDef(m.id)!.goals[2]);
  });

  it('progress: sums add, max keeps the best run', () => {
    const ms = [
      { id: 'coins-total', goal: 300, have: 250, done: false, carried: false },
      { id: 'coins-run', goal: 100, have: 60, done: false, carried: false },
    ];
    const p = progressMissions(ms, { coins: 70 });
    expect(p.missions.map((m) => [m.have, m.done])).toEqual([[300, true], [70, false]]);
    expect(p.finished).toEqual(['coins-total']);
    expect(missionText(ms[0]!)).toBe('Collect 300 coins');
  });

  it('started missions are carried one more day, untouched and finished ones replaced', () => {
    let s: Save = openDay(defaultSave(), '2027-01-01').save;
    const [a, b, c] = s.daily.missions;
    s = { ...s, daily: { ...s.daily, missions: [{ ...a!, have: 1 }, { ...b!, have: b!.goal, done: true }, c!] } };
    s = openDay(s, '2027-01-02').save;
    const carried = s.daily.missions.filter((m) => m.carried);
    expect(carried).toEqual([{ ...a!, have: 1, carried: true }]);
    expect(s.daily.missions.filter((m) => !m.carried)).toHaveLength(3);
    expect(s.daily.missions.filter((m) => !m.carried).map((m) => m.id)).not.toContain(a!.id);
    // a carried mission is not carried a second time
    const day3 = rollMissions(s, '2027-01-03');
    expect(day3.filter((m) => m.carried)).toEqual([]);
  });

  it('one free swap a day, same group', () => {
    const s = openDay({ ...defaultSave(), runs: 1 }, '2027-01-01').save;
    const r = swapMission(s, 0, '2027-01-01');
    expect(r.ok).toBe(true);
    expect(r.save.daily.missions[0]!.id).not.toBe(s.daily.missions[0]!.id);
    expect(missionDef(r.save.daily.missions[0]!.id)!.group).toBe(missionDef(s.daily.missions[0]!.id)!.group);
    expect(swapMission(r.save, 1, '2027-01-01').ok).toBe(false);
  });

  it('missions data: one to three goals, known groups, known needs', () => {
    for (const m of MISSIONS) {
      expect(m.goals).toHaveLength(3);
      expect(['collect', 'skill', 'journey']).toContain(m.group);
      for (const n of m.needs) expect(['tube', 'leap', 'endless', 'daily', 'star'].includes(n) || n.startsWith('level:')).toBe(true);
    }
  });
});
