// Level conversion (handoff/sim-spec.md section 10): the proof that the six
// original levels were converted and not replaced, and the static checks of
// 10.4. `npm run levels` runs this file with LEVELS_WRITE=1, which writes the
// files first; without it the files on disk must be exactly the tool's output.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintLevel, type ExceptionEntry } from '../../tools/level-lint';
import {
  LEVEL_IDS, PLAN, TUBE_LOOPS, migrateLevels, outputs, readInputs, writeLevels,
} from '../../tools/migrate-levels';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../../levels/index';
import { DEFAULT_TUNING as T, halfWidth, type Item, type LevelData } from '../src/index';

const root = path.resolve(__dirname, '../..');
if (process.env.LEVELS_WRITE) writeLevels(root);

const { legacy, overrides } = readInputs(root);
const result = migrateLevels(legacy, overrides);
const exceptions = JSON.parse(fs.readFileSync(path.join(root, 'levels', 'exceptions.json'), 'utf8')) as ExceptionEntry[];
const items = (d: LevelData): Item[] => d.chunks.flatMap((c) => c.items);

describe('the tool', () => {
  it('is deterministic and the checked-in files are its output, byte for byte', () => {
    const a = outputs(root);
    const b = outputs(root);
    expect([...a.keys()].sort()).toEqual([...LEVEL_IDS.map((id) => `levels/${id}.json`), 'levels/exceptions.json'].sort());
    for (const [p, text] of a) {
      expect(b.get(p)).toBe(text);
      expect(fs.readFileSync(path.join(root, p), 'utf8'), `${p} is stale: run npm run levels`).toBe(text);
    }
  });

  it('hand fixes are visible here (overrides.json snapshot)', () => {
    // WP7: a hazard near the top of each wall in every level after Sunset Cove (x = +/-0.95, 16.2 m), because a
    // rider holding a line at 16 or 17 m met nothing (wall rows end 1.5 m under the lip, sharks reach 14.5 m);
    // and one at 11 m in night-reef, where a line threaded the 0.3 m gap between two wall-row buoys.
    const lip = (t: string, s: number, x: number): Item => ({ t, s, x });
    expect(overrides).toEqual({
      'coral-kelp': {
        add: [lip('coral', 18, 0.95), lip('coral', 52, -0.95)],
        x: { '3': 0.371, '8': 0.371, '14': 0.371, '20': 0.371, '26': 0.371, '32': 0.371 },
      },
      'coral-run': { x: { '24': -0.009 } },
      'lava-run': { x: { '1': -0.45, '2': 0.25, '3': -0.45, '4': -0.45, '5': -0.25, '6': -0.45, '7': -0.45, '8': -0.45, '9': 0.25, '10': -0.45, '11': -0.45, '13': -0.45, '14': -0.45, '15': 0.25, '16': -0.45, '17': -0.45, '18': -0.45 } },
      'night-run': { x: { '6': -0.378 } },
      'night-reef': { add: [lip('coral', 55, 0.95), lip('coral', 55, 0.646)] },
      'night-close': { add: [lip('coral', 40, -0.95)] },
      'storm-squall': { add: [lip('rock', 32, -0.95)] },
      'storm-close': { add: [lip('rock', 15, 0.95)] },
      'arctic-berg': { add: [lip('rock', 69, 0.95)] },
      'arctic-drift': { add: [lip('rock', 70, -0.95)] },
      'lava-narrow': { add: [lip('rock', 134, 0.95), lip('rock', 181, -0.95)] },
      // after the WP7 ramp move a line at 2 m rode a vent over Lava's floor hazards
      'lava-chain': { add: [lip('rock', 40, 0.118)] },
    });
  });

  it('the registry lists the converted levels in campaign order', () => {
    expect(CAMPAIGN.map((l) => l.id)).toEqual(LEVEL_IDS.slice(0, 5));
    expect(BONUS.map((l) => l.id)).toEqual(['lava-tubes']);
    expect(ALL_LEVELS.map((l) => l.id)).toEqual(LEVEL_IDS);
    for (const l of ALL_LEVELS) expect(l.format).toBe(2);
  });
});

describe.each(LEVEL_IDS)('%s', (id) => {
  const d = result.levels.find((l) => l.id === id)!;
  const L = legacy.find((l) => l.id === id)!;
  const plan = PLAN[id]!;

  it('keeps every legacy item one for one: same t, s, air, text, in order', () => {
    expect(d.chunks.map((c) => c.id)).toEqual(L.chunks.map((c) => c.id));
    L.chunks.forEach((lc, ci) => {
      const c = d.chunks[ci]!;
      expect([c.length, c.waveSpeed, c.radius, c.closeOut, c.weight]).toEqual([lc.length, lc.waveSpeed, lc.radius, lc.closeOut, lc.weight]);
      expect(c.tubeLoops).toBe(TUBE_LOOPS[c.id]);
      const kept = c.items.filter((it) => !it.add).map((it) => [it.t, it.s, !!it.air, it.text, it.len]);
      expect(kept).toEqual(lc.items.map((it) => [it.t, it.s, !!it.air, it.text, it.len]));
      for (const it of c.items) {
        expect(Math.abs(it.x)).toBeLessThanOrEqual(1);
        expect(it.s).toBeGreaterThanOrEqual(0);
        expect(it.s).toBeLessThanOrEqual(c.length);
      }
    });
    expect([d.id, d.name, d.sky, d.water, d.dark]).toEqual([L.id, L.name, L.sky, L.water, L.dark]);
  });

  it('has six pearls numbered 0 to 5, legacy pearls first in s order', () => {
    const pearls = items(d).filter((it) => it.t === 'pearl');
    expect(pearls.map((p) => p.gem).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    const nLegacy = items(d).filter((it) => it.t === 'pearl' && !it.add).length;
    for (const p of pearls) expect(p.gem! < nLegacy).toBe(!p.add);
  });

  it('places coins within 10% of the target', () => {
    const n = items(d).filter((it) => it.t === 'dollar').length;
    expect(n).toBeGreaterThanOrEqual(Math.ceil(plan.coins * 0.9));
    expect(n).toBeLessThanOrEqual(Math.floor(plan.coins * 1.1));
  });

  it('has the leaping sharks and added enrichment of the table', () => {
    const fins = items(d).filter((it) => it.t === 'jetski');
    expect(fins.filter((f) => f.leap).length).toBe(plan.leapAll);
    expect(fins.filter((f) => f.add).length).toBe(plan.sharks);
    expect(fins.filter((f) => f.add && f.leap).length).toBe(plan.sharkLeaps);
    expect(items(d).filter((it) => it.t === 'ramp').length).toBe(plan.ramps);
    expect(items(d).filter((it) => it.t === 'jelly' && it.add).length).toBe(plan.jelly);
  });

  it('passes the static checks of 10.4 (or the failure is a listed exception)', () => {
    const f = lintLevel(d, L, plan, T, exceptions);
    expect(f.map((x) => `${x.rule} ${x.chunk} ${x.t}@${x.s}: ${x.msg}`)).toEqual([]);
  });
});

describe('specific rules', () => {
  const get = (id: string): LevelData => result.levels.find((l) => l.id === id)!;

  it('Hurricane Alley: 2 of its 3 legacy fins leap (storm-run, not storm-squall); Lava Tubes 0 of 1', () => {
    const fins = (id: string, chunk: string): Item[] => get(id).chunks.find((c) => c.id === chunk)!.items.filter((it) => it.t === 'jetski' && !it.add);
    expect(fins('hurricane-alley', 'storm-squall').map((f) => f.leap)).toEqual([false]);
    expect(fins('hurricane-alley', 'storm-run').map((f) => f.leap)).toEqual([true, true]);
    expect(fins('lava-tubes', 'lava-run').map((f) => f.leap)).toEqual([false]);
  });

  it('vent coins stay on their vents: all 21 of Lava Tubes', () => {
    let n = 0;
    for (const c of get('lava-tubes').chunks) {
      let vent: Item | null = null;
      let prev = -Infinity;
      for (const it of c.items.filter((it) => !it.add)) {
        if (it.t === 'vent') { vent = it; prev = it.s; continue; }
        if (vent && it.air && it.t === 'dollar' && it.s - prev <= 20) { expect(it.x).toBe(vent.x); prev = it.s; n++; }
      }
    }
    expect(n).toBe(21);
  });

  it('Sunset Cove: a plain fin in cove-stall, a prompted leaping shark in cove-finish', () => {
    const cove = get('sunset-cove');
    const stall = cove.chunks.find((c) => c.id === 'cove-stall')!.items.filter((it) => it.t === 'jetski');
    expect(stall.map((f) => [f.add, f.leap])).toEqual([[true, false]]);
    const fin = cove.chunks.find((c) => c.id === 'cove-finish')!.items;
    const shark = fin.find((it) => it.t === 'jetski')!;
    expect(shark.leap).toBe(true);
    expect(fin.some((it) => it.t === 'prompt' && it.text === 'shark' && it.s < shark.s)).toBe(true);
    const near = fin.filter((it) => it !== shark && ['rock', 'coral', 'kelp', 'ramp', 'jetski', 'jelly'].includes(it.t) && Math.abs(it.s - shark.s) < 27);
    expect(near).toEqual([]);
  });

  it('a shield before the first tube that requires a loop, a tube prompt before the first tube', () => {
    const storm = get('hurricane-alley').chunks.find((c) => c.id === 'storm-close')!;
    expect(storm.items.filter((it) => it.t === 'wax' && it.add)).toEqual([{ t: 'wax', s: 83, x: 0, add: true }]);
    const coral = get('coral-shallows').chunks.find((c) => c.id === 'coral-closeout')!;
    expect(coral.items.filter((it) => it.t === 'prompt' && it.text === 'tube').length).toBe(1);
  });

  it('tube coins lie on the loop path and continue to the exit', () => {
    const W = halfWidth(T);
    for (const d of result.levels) {
      for (const c of d.chunks) {
        if (!c.closeOut) continue;
        const [c0, c1] = c.closeOut as [number, number];
        const coins = c.items.filter((it) => it.t === 'dollar' && it.s >= c0 && it.s < c1);
        expect(coins.length).toBeGreaterThan(15);
        expect(c1 - coins[coins.length - 1]!.s).toBeLessThanOrEqual(3.5);
        // a loop: the coins pass the top seam (|x| near 1) at least once
        expect(coins.some((it) => Math.abs(it.x) * W > W - 2)).toBe(true);
      }
    }
  });

  it('the lint catches each kind of fault', () => {
    const L = legacy.find((l) => l.id === 'hurricane-alley')!;
    const plan = PLAN['hurricane-alley']!;
    const broken = (f: (d: LevelData) => void): string[] => {
      const d = JSON.parse(JSON.stringify(get('hurricane-alley'))) as LevelData;
      f(d);
      return [...new Set(lintLevel(d, L, plan, T, exceptions).map((x) => x.rule))].sort();
    };
    const chunk = (d: LevelData, id: string): Item[] => d.chunks.find((c) => c.id === id)!.items;
    expect(broken(() => {})).toEqual([]);
    // three rocks across the floor leave 2 m gaps
    expect(broken((d) => { chunk(d, 'storm-gusts').push(...[-0.235, 0, 0.235].map((x) => ({ t: 'rock', s: 20, x, add: true }))); })).toEqual(['floor']);
    // a rock beside a coin
    expect(broken((d) => {
      const c = chunk(d, 'storm-gusts').find((it) => it.t === 'dollar' && !it.add)!;
      chunk(d, 'storm-gusts').push({ t: 'rock', s: c.s + 1, x: c.x, add: true });
    })).toContain('coin');
    // a legacy item dropped, a pearl renumbered, a ramp in a tube, a hazard at the finish
    expect(broken((d) => { chunk(d, 'storm-run').splice(chunk(d, 'storm-run').findIndex((it) => !it.add), 1); })).toEqual(['legacy']);
    expect(broken((d) => { chunk(d, 'storm-bolts').find((it) => it.t === 'pearl')!.gem = 9; })).toEqual(['gems']);
    expect(broken((d) => { chunk(d, 'storm-close').push({ t: 'ramp', s: 120, x: 0, add: true }); })).toContain('launch');
    expect(broken((d) => { chunk(d, 'storm-run').push({ t: 'ice', s: 185, x: 0.5, add: true }); })).toEqual(['end']);
    // a ramp moved off its row
    expect(broken((d) => { chunk(d, 'storm-bolts').find((it) => it.t === 'ramp')!.s -= 2; })).toContain('ramp');
  });

  it('exceptions: at most 12, each a legacy item with a reason', () => {
    expect(exceptions).toEqual(result.exceptions);
    expect(exceptions.length).toBeLessThanOrEqual(12);
    for (const e of exceptions) {
      const lc = legacy.find((l) => l.id === e.level)!.chunks.find((c) => c.id === e.chunk)!;
      expect(lc.items[e.index]!.t).toBe(e.t);
      expect(lc.items[e.index]!.s).toBe(e.s);
      expect(e.reason.length).toBeGreaterThan(10);
    }
  });
});
