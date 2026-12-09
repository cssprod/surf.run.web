// Par of each level (sim-spec 9.4, docs/economy.md stars): midway between the
// clean bot's score and the trick bot's score, rounded to 100, on the STOCK
// loadout (the Longboard every player starts with). The trick bot's score is
// the median of five fixed seeds, so at least three of them reach par; the
// levels test proves at least one does and that levels/par.json holds exactly
// these numbers (write it with PAR_WRITE=1 npx vitest run sim/test/levels.test.ts).
import { STOCK, compileLevel, score, type LevelData, type Tuning } from '../sim/src/index';
import { cleanBot, runBot, trickBot } from './bots';

export const TRICK_SEEDS = [1, 2, 3, 4, 5];

export interface ParRow {
  /** clean bot score (finished) */
  clean: number;
  /** trick bot scores on TRICK_SEEDS (0 if that run did not finish) */
  tricks: number[];
  par: number;
}

const median = (v: number[]): number => {
  const s = [...v].sort((p, q) => p - q);
  return s[Math.floor(s.length / 2)]!;
};

/** Clean and trick runs of one level and its par. Throws if the clean bot does not finish. */
export function parOf(L: LevelData, t: Tuning = STOCK): ParRow {
  const c = compileLevel(L, t);
  const clean = runBot(c, t, cleanBot(c, t)).end;
  if (clean.mode !== 'done') throw new Error(`par: the clean bot did not finish ${L.id} (${clean.cause} at ${Math.round(clean.s)})`);
  const tricks = TRICK_SEEDS.map((seed) => {
    const e = runBot(c, t, trickBot(c, t, seed)).end;
    return e.mode === 'done' ? score(e, t) : 0;
  });
  const cs = score(clean, t);
  return { clean: cs, tricks, par: Math.round((cs + median(tricks)) / 2 / 100) * 100 };
}

/** `{ <levelId>: par }` for levels/par.json, plus the runs behind it. */
export function computePar(levels: LevelData[], t: Tuning = STOCK): { par: Record<string, number>; rows: Record<string, ParRow> } {
  const par: Record<string, number> = {};
  const rows: Record<string, ParRow> = {};
  for (const L of levels) {
    const r = parOf(L, t);
    rows[L.id] = r;
    par[L.id] = r.par;
  }
  return { par, rows };
}
