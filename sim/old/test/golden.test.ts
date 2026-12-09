// The golden replays in handoff/replays are the contract with the Unity port.
// If this fails, the sim's behaviour changed: either undo the change, or run
// `npm run handoff` to regenerate the package and tell the Unity side.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../../levels/legacy/index';
import { buildEndless, compileLevel, createState, decodeFrames, replayMatches, step, type Replay } from '../src/index';

const dir = path.resolve(__dirname, '../../../handoff/replays');
const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json') : [];

// TODO(WP11): the old sim is frozen in sim/old/ while the new sim is built in
// sim/src/. WP11 regenerates handoff/replays from the new sim and un-skips the
// golden test (moved back to sim/test/golden.test.ts).
describe.skip('golden replays (old sim, skipped until WP11)', () => {
  it('the package holds 20 to 30 replays', () => {
    expect(names.length).toBeGreaterThanOrEqual(20);
    expect(names.length).toBeLessThanOrEqual(30);
  });
  for (const f of names) {
    it(f, () => {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Replay;
      const course = r.level === 'endless'
        ? buildEndless(ALL_LEVELS, r.seed!, r.tuning)
        : compileLevel(ALL_LEVELS.find((l) => l.id === r.level)!, r.tuning);
      let st = createState(course, r.tuning);
      const marks = new Map(r.checkpoints!.map((c) => [c.tick, c]));
      for (const inp of decodeFrames(r.frames)) {
        st = step(st, inp, r.tuning, course);
        const m = marks.get(st.tick);
        if (m) expect({ tick: st.tick, s: st.s, v: st.v, theta: st.theta, gap: st.gap, points: st.points, coins: st.coins, mode: st.mode }).toEqual(m);
      }
      expect(replayMatches(r, st)).toBe(true);
    });
  }
});
