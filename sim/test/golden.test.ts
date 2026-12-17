// The golden replays in handoff/replays guard the sim's determinism (the Unity
// port is shelved; verified leaderboards re-simulate replays, docs/ROADMAP.md
// Phase 9; handoff/sim-spec.md section 15). Every one must replay exactly on the
// current sim, levels and data: same course hash, every checkpoint field and
// the end state bit for bit. The package's data and level files must also be
// copies of the repo's. Any change to sim rules, tuning, tricks, boards,
// upgrades or levels breaks this test on purpose: update handoff/sim-spec.md
// if a rule changed, run `npm run handoff` and commit the regenerated package.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { campaignJson, courseOfReplay } from '../../tools/handoff-gen';
import { PROBE_LEVELS } from '../../tools/probes';
import { createState, decodeFrames, quantize, replayMatches, score, step, type Replay } from '../src/index';

const root = path.resolve(__dirname, '../..');
const pkg = path.join(root, 'handoff');
const dir = path.join(pkg, 'replays');
const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json').sort() : [];
const read = (p: string): string => fs.readFileSync(p, 'utf8');
const STALE = 'the handoff package is stale: run `npm run handoff`';

describe('handoff package', () => {
  it('holds the 36 golden replays of its index', () => {
    const index = JSON.parse(read(path.join(dir, 'index.json'))) as Array<{ file: string }>;
    expect(index.map((r) => r.file).sort()).toEqual(names);
    expect(names.length).toBe(36);
  });
  it('data and level files are copies of the repo\'s', () => {
    for (const f of ['tuning', 'tricks', 'boards', 'upgrades']) {
      expect(read(path.join(pkg, 'data', `${f}.json`)), `${STALE} (data/${f}.json)`).toBe(read(path.join(root, 'sim/data', `${f}.json`)));
    }
    for (const L of ALL_LEVELS) {
      expect(read(path.join(pkg, 'levels', `${L.id}.json`)), `${STALE} (levels/${L.id}.json)`).toBe(read(path.join(root, 'levels', `${L.id}.json`)));
    }
    expect(read(path.join(pkg, 'levels', 'par.json')), STALE).toBe(read(path.join(root, 'levels', 'par.json')));
    expect(read(path.join(pkg, 'levels', 'campaign.json')), STALE).toBe(campaignJson());
    for (const L of PROBE_LEVELS) {
      expect(read(path.join(pkg, 'levels', 'probes', `${L.id}.json`)), STALE).toBe(JSON.stringify(L, null, 1) + '\n');
    }
  });
});

describe('golden replays', () => {
  for (const f of names) {
    it(f, () => {
      const r = JSON.parse(read(path.join(dir, f))) as Replay;
      expect(r.version).toBe(4);
      const course = courseOfReplay(r);
      expect(course.hash, 'course hash: the level data differ').toBe(r.course.hash);
      const marks = new Map((r.checkpoints ?? []).map((c) => [c.tick, c]));
      let st = createState(course, r.tuning);
      let ticks = 0;
      for (const inp of decodeFrames(r.frames)) {
        st = step(st, quantize(inp), r.tuning, course);
        ticks++;
        const m = marks.get(st.tick);
        if (m) {
          // field by field with ===, as the port compares them (JSON has no -0)
          const got = { tick: st.tick, s: st.s, v: st.v, x: st.x, vx: st.vx, h: st.h, points: st.points, coins: st.coins, mode: st.mode };
          for (const k of Object.keys(m) as Array<keyof typeof m>) expect(got[k] === m[k], `tick ${m.tick} ${k}: ${got[k]} != ${m[k]}`).toBe(true);
          marks.delete(st.tick);
        }
      }
      expect(marks.size, 'checkpoints never reached').toBe(0);
      expect(ticks).toBe(r.expect.ticks);
      expect({ ticks: st.tick, s: st.s, score: score(st, r.tuning), coins: st.coins, gems: st.gems, mode: st.mode, cause: st.cause }).toEqual(r.expect);
      expect(replayMatches(r, st)).toBe(true);
    });
  }
});
