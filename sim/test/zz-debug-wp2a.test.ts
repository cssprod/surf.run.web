import { it } from 'vitest';
import path from 'node:path';
import { readInputs, migrateLevels } from '../../tools/migrate-levels';
import { Geo, scriptedAir, passing } from '../../tools/level-lint';
import { DEFAULT_TUNING as T } from '../src/types';
it('debug', () => {
  const root = path.resolve(__dirname, '../..');
  const { legacy, overrides } = readInputs(root);
  const r = migrateLevels(legacy, overrides);
  for (const d of r.levels) {
    const g = new Geo(d.chunks, T);
    let tot = 0, got = 0;
    d.chunks.forEach((c, ci) => {
      const lip = c.items.filter((i) => !i.add && i.air && i.t !== 'jelly' && Math.abs(i.x) > 0.9);
      // groups
      let grp: typeof lip = [];
      const flush = () => {
        if (!grp.length) return;
        const f = grp[0]!; const side = Math.sign(f.x); const v = g.cruise(ci, f.s);
        const w0 = g.ws(ci, f.s) - 0.1 * v;
        const path = scriptedAir(w0, side * g.W, -side * T.lipKick, T.lipVy, v, T);
        for (const q of grp) { tot++; const p = passing(path, g.ws(ci, q.s)); if (p && p.h >= T.airPickMinH && Math.abs(p.x - q.x * g.W) <= T.airPickHalfWidth) got++; }
        console.log(d.id, c.id, grp.map((q) => q.s).join(','), 'air ends', ((path[path.length-1]!.w - g.ws(ci,f.s)) / g.ls).toFixed(1), 'm after first');
        grp = [];
      };
      let prev = -1e9;
      for (const q of lip) { if (q.s - prev > 12) flush(); grp.push(q); prev = q.s; }
      flush();
    });
    console.log(d.id, 'legacy lip air coins', tot, 'collected by one lip launch', got);
  }
});
