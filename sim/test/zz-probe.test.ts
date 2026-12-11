import { it } from 'vitest';
import fs from 'node:fs';
import { ALL_LEVELS, PAR } from '../../levels/index';
import { DEFAULT_TUNING, compileLevel } from '../src/index';
it('probe', () => {
  const out: string[] = [];
  const spots: Record<string, number[]> = { 'sunset-cove': [609, 1312, 1715], 'coral-shallows': [343, 1068, 1995], 'bioluminescent-night': [714, 966, 1008] };
  for (const [id, ds] of Object.entries(spots)) {
    const L = ALL_LEVELS.find((l) => l.id === id)!;
    const c = compileLevel(L, DEFAULT_TUNING, PAR[id] ?? 0);
    for (const d of ds) {
      const seg = c.segs.find((s) => s.s0 <= d && s.s1 > d)!;
      out.push(`${id} @${d}: chunk ${(seg as any).chunk ?? (seg as any).name ?? '?'} v ${seg.v ?? ''}`);
      for (const it of c.items) if (it.s > d - 60 && it.s < d + 8 && it.id !== 'coin') out.push(`   s ${it.s.toFixed(1)} ${it.id} x ${(it as any).x?.toFixed?.(2)} ${JSON.stringify({ ...it, s: undefined, id: undefined, x: undefined })}`);
    }
  }
  fs.writeFileSync('/tmp/claude-0/s/417864563058/scratchpad/spots.txt', out.join('\n'));
});
