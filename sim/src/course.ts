// Level compile and the Endless builder (sim-spec sections 4.2 and 11).
// Runs once per course, never per tick. Pure: the only randomness is the
// seeded generator of hash.ts.
import { halfWidth, loopX, cruiseAt } from './lateral';
import { fnv1a32, hex8, rng } from './hash';
import type {
  Biome, CItem, Chunk, Course, EndlessOpts, Item, LegacyLevel, LevelData, Seg, Tuning,
} from './types';
import { DEFAULT_TUNING } from './types';

/** Ids that become `sub` (harmless) inside a tube span, exit included (sim-spec 4.2). */
const SUB_IDS = new Set(['rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski', 'jelly']);
/** Most pearls a level may number (`gemMask` is 32-bit; sim-spec 4.2). */
const MAX_GEMS = 30;

/** `round(x)` of the spec: `floor(x + 0.5)` (sim-spec 16). */
const round = (x: number): number => Math.floor(x + 0.5);
const round3 = (x: number): number => Math.floor(x * 1000 + 0.5) / 1000;

// ---------------------------------------------------------------- format 1

/**
 * Format 1 -> format 2 for the parts the sim is responsible for (sim-spec 4.2):
 * `x = m(th)` on the right side with the radial map of 10.2 rule 1, pushes by
 * rule 7 with `side = 1`, pearls numbered in course order. No runs, unfolding,
 * slots or enrichment: those are the migration tool's.
 */
export function fromLegacy(d: LegacyLevel, t: Tuning = DEFAULT_TUNING): LevelData {
  const W = halfWidth(t);
  const seam = t.floorHalf / W;
  const m = (th: number): number => {
    const v = th <= 90 ? seam * th / 90 : seam + (1 - seam) * (th - 90) / 60;
    return round3(Math.max(0, Math.min(1, v)));
  };
  let gem = 0;
  const chunks: Chunk[] = d.chunks.map((c) => {
    const order = c.items.map((it, i) => ({ it, i })).sort((p, q) => p.it.s - q.it.s || p.i - q.i);
    const gemOf = new Map<number, number>();
    for (const { it, i } of order) if (it.t === 'pearl') gemOf.set(i, gem < MAX_GEMS ? gem++ : -1);
    const items: Item[] = c.items.map((it, i) => {
      const out: Item = { t: it.t, s: it.s, x: m(it.th) };
      if (it.air) out.air = true;
      if (it.text !== undefined) out.text = it.text;
      if (it.len !== undefined) out.len = it.len;
      if (it.t === 'gust' && it.push !== undefined) out.push = Math.sign(it.push) * t.gustPush * Math.abs(it.push) / 45;
      else if (it.t === 'berg' && it.push !== undefined) out.push = Math.sign(it.push) * t.bergPush * Math.abs(it.push) / 140;
      if (it.t === 'pearl') out.gem = gemOf.get(i)!;
      return out;
    });
    const ch: Chunk = { id: c.id, length: c.length, items };
    if (c.waveSpeed !== undefined) ch.waveSpeed = c.waveSpeed;
    if (c.radius !== undefined) ch.radius = c.radius;
    if (c.closeOut !== undefined) ch.closeOut = c.closeOut;
    if (c.weight !== undefined) ch.weight = c.weight;
    return ch;
  });
  const out: LevelData = { format: 2, id: d.id, name: d.name, sky: d.sky, water: d.water, chunks };
  if (d.dark !== undefined) out.dark = d.dark;
  return out;
}

const asFormat2 = (d: LevelData | LegacyLevel, t: Tuning): LevelData =>
  (d as { format?: number }).format === 2 ? (d as LevelData) : fromLegacy(d as LegacyLevel, t);

// ---------------------------------------------------------------- laying chunks

interface Laid { chunk: Chunk; biome: number; ls: number; speed: number; mirror: boolean; endless: boolean }

const hasSpan = (c: Chunk): boolean => Array.isArray(c.closeOut) && c.closeOut.length === 2;

function lay(laid: Laid[], t: Tuning): { segs: Seg[]; items: CItem[]; length: number } {
  const W = halfWidth(t);
  const segs: Seg[] = [];
  const items: CItem[] = [];
  let D = 0;
  for (const L of laid) {
    const c = L.chunk;
    const ls = L.ls;
    const s0 = D;
    const s1 = s0 + c.length * ls;
    let close0 = -1;
    let close1 = -1;
    if (hasSpan(c)) {
      const [f, e] = c.closeOut as [number, number];
      if (!(e > f) || f * ls < t.tubeLead || (c.length - e) * ls < t.tubeLead) {
        throw new Error(`tube room: chunk ${c.id} needs ${t.tubeLead} m before and after its span [${f}, ${e}] (sim-spec 4.2)`);
      }
      close0 = s0 + f * ls;
      close1 = s0 + e * ls;
    }
    const radius = c.radius ?? t.refRadius;
    segs.push({
      id: c.id, biome: L.biome, s0, s1, ls, speed: L.speed, radius, scale: radius / t.refRadius,
      close0, close1, tubeLoops: close0 >= 0 ? (c.tubeLoops ?? 0) : 0,
    });
    const sg = L.mirror ? -1 : 1;
    for (const it of c.items) {
      if (L.endless && it.t === 'prompt') continue;
      const s = s0 + it.s * ls;
      let push = it.push ?? 0;
      let len = it.len ?? 0;
      if (it.t === 'gust') { push = it.push ?? t.gustPush; len = it.len ?? t.gustLen; }
      if (it.t === 'berg') { push = it.push ?? t.bergPush; len = it.len ?? t.bergLen; }
      let gem = -1;
      if (it.t === 'pearl' && !L.endless && it.gem !== undefined) {
        if (!(it.gem >= 0 && it.gem < MAX_GEMS && Math.floor(it.gem) === it.gem)) throw new Error(`pearl gem ${it.gem} out of 0..29 in ${c.id}`);
        gem = it.gem;
      }
      items.push({
        t: it.t, s, x: sg * it.x * W, air: !!it.air, h: it.h ?? 0, text: it.text ?? '',
        push: sg * push, len: len * ls, leap: !!it.leap, gem,
        sub: close0 >= 0 && SUB_IDS.has(it.t) && s >= close0 && s <= close1,
      });
    }
    D = s1;
  }
  items.sort((p, q) => p.s - q.s); // stable
  return { segs, items, length: D };
}

function courseHash(segs: Seg[], items: CItem[]): string {
  let str = '';
  for (const g of segs) {
    str += `${g.id}|${round(g.s0 * 1000)}|${round(g.s1 * 1000)}|${round(g.close0 * 1000)}|${round(g.close1 * 1000)}|${g.tubeLoops};`;
  }
  for (const it of items) str += `${it.t}|${round(it.s * 1000)}|${round(it.x * 1000)};`;
  return hex8(fnv1a32(str));
}

function finishCourse(
  id: string, endless: boolean, laid: Laid[], biomes: Biome[], t: Tuning, speedStep: number, capDist: number, par: number,
): Course {
  const { segs, items, length } = lay(laid, t);
  const gems = items.filter((i) => i.t === 'pearl');
  if (!endless) {
    const seen = new Set<number>();
    for (const g of gems) {
      if (g.gem < 0) continue;
      if (seen.has(g.gem)) throw new Error(`pearl gem ${g.gem} used twice in ${id}`);
      seen.add(g.gem);
    }
  }
  return {
    id, endless, length, segs, items, biomes, speedStep, capDist, par,
    coinsPlaced: items.filter((i) => i.t === 'dollar').length, gems: gems.length, hash: courseHash(segs, items),
  };
}

const biomeOf = (d: LevelData): Biome => ({ name: d.name, sky: d.sky, water: d.water, dark: !!d.dark });

/** Lays the chunks end to end in world metres. Accepts format 2 and format 1 (legacy / old editor) files. */
export function compileLevel(d: LevelData | LegacyLevel, t: Tuning = DEFAULT_TUNING, par = 0): Course {
  const L = asFormat2(d, t);
  const laid: Laid[] = L.chunks.map((chunk) => ({
    chunk, biome: 0, ls: t.lengthScale, speed: (chunk.waveSpeed ?? t.waveSpeed) * t.speedScale, mirror: false, endless: false,
  }));
  return finishCourse(L.id, false, laid, [biomeOf(L)], t, t.levelSpeedStep, 0, par);
}

// ---------------------------------------------------------------- Endless

/** Transition chunk of section 11 step 3 (fixed shape, not tuning). */
function transitionChunk(n: number, t: Tuning): Chunk {
  const side = n % 2 === 0 ? 1 : -1;
  const x = 0.2 * side;
  const items: Item[] = [20, 30, 40, 50, 60].map((s) => ({ t: 'dollar', s, x }));
  // the run's opening chunk is a quiet coin lead: no ramp in the first seconds (owner: the jump came too early)
  if (n > 0) {
    items.push({ t: 'ramp', s: 66, x });
    for (const s of [69, 72, 75]) items.push({ t: 'dollar', s, x, air: true });
  }
  return { id: `transition-${n}`, length: t.endlessTransitionLen, items };
}

/**
 * Generated tube chunk of section 11 step 4 (length 130, span [30, 100]). The
 * span is 70 authored m so that it lasts 1.6 Longboard standing loops even at
 * speedMax (a 60 m span lasted only 1.49 at 80 m/s, below the guarantee).
 */
function tubeChunk(count: number, side: number, ls: number, cruise: number, t: Tuning): Chunk {
  const W = halfWidth(t);
  const items: Item[] = [];
  for (let s = 30; s < 100; s += 3.5) {
    const ticks = round((s - 30) * ls / cruise * t.tickHz);
    items.push({ t: 'dollar', s, x: round3(loopX(0.2 * side * W, side, false, ticks, t) / W) });
  }
  return { id: `tube-${count}`, length: 130, closeOut: [30, 100], items };
}

/** One long seeded course from the level pool (`ALL_LEVELS`). */
export function buildEndless(levels: LevelData[], seed: number, t: Tuning = DEFAULT_TUNING, opts: EndlessOpts = {}): Course {
  const pool2 = levels.map((l) => asFormat2(l, t));
  if (pool2.length === 0) throw new Error('buildEndless: no levels');
  const total = opts.total ?? t.endlessTotal;
  const campaign = Math.max(1, Math.min(pool2.length, opts.campaign ?? pool2.length));
  const speed = t.endlessWaveSpeed * t.speedScale;
  const capDist = t.speedStepDist * Math.ceil((t.speedCap - speed) / t.endlessSpeedStep);
  // a stand-in course for cruiseAt while laying chunks (speed depends only on D)
  const probeSeg: Seg = { id: '', biome: 0, s0: 0, s1: 0, ls: 1, speed, radius: t.refRadius, scale: 1, close0: -1, close1: -1, tubeLoops: 0 };
  const probe: Course = {
    id: '', endless: true, length: 0, segs: [probeSeg], items: [], biomes: [], speedStep: t.endlessSpeedStep, capDist,
    par: 0, coinsPlaced: 0, gems: 0, hash: '',
  };
  const lsAt = (D: number, c: Chunk): number => {
    const ratio = Math.max(1, cruiseAt(D, probeSeg, probe, t) / ((c.waveSpeed ?? t.waveSpeed) * t.speedScale));
    return t.lengthScale * (1 + t.endlessStretch * (ratio - 1));
  };

  const next = rng(seed);
  const laid: Laid[] = [];
  let S = 0;
  let D = 0;
  let prev = -1;
  // the start counts as a tube exit, so the first tube comes after endlessTubeMinGap at the earliest
  // (it was -10000, which forced a tube right after the opening chunk: 8 s into the run)
  let lastTube = 0;
  let tubes = 0;
  const add = (chunk: Chunk, biome: number, mirror: boolean): void => {
    const ls = lsAt(D, chunk);
    laid.push({ chunk, biome, ls, speed, mirror, endless: true });
    S += chunk.length;
    D += chunk.length * ls;
  };

  for (let n = 0; D < total; n++) {
    const m = n < t.endlessBonusFromBiome ? campaign : pool2.length;
    // the first level (the tutorial, quiet on purpose) opens the run and is never drawn again
    const lo = m > 2 ? 1 : 0;
    let b = lo + Math.floor(next() * (m - lo));
    if (n === 0) b = 0;
    else if (b === prev) b = b + 1 < m ? b + 1 : lo;
    prev = b;
    const pool = pool2[b]!.chunks.filter((c) => (c.weight ?? 1) > 0);
    if (pool.length === 0) throw new Error(`buildEndless: level ${pool2[b]!.id} has no chunk with weight > 0`);
    const sum = pool.reduce((acc, c) => acc + (c.weight ?? 1), 0);
    const side = n % 2 === 0 ? 1 : -1;

    add(transitionChunk(n, t), b, false);

    const end = S + t.endlessBiomeLength;
    // the run opens on the first level's own first chunk (quiet on purpose: no ramp, no tube) after transition-0
    let opening = n === 0;
    while (S < end) {
      let r = next() * sum;
      let pick = 0;
      let found = false;
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i]!.weight ?? 1;
        if (r <= 0) { pick = i; found = true; break; }
      }
      if (!found) pick = 0;
      if (opening) { pick = 0; opening = false; }
      let chunk: Chunk = pool[pick]!;
      if (hasSpan(chunk) && S - lastTube < t.endlessTubeMinGap) {
        for (let j = 1; j < pool.length; j++) {
          const c = pool[(pick + j) % pool.length]!;
          if (!hasSpan(c)) { chunk = c; break; }
        }
      } else if (!hasSpan(chunk) && S - lastTube > t.endlessTubeMaxGap) {
        const withTube = pool.find(hasSpan);
        if (withTube) chunk = withTube;
        else {
          const ls = lsAt(D, { id: '', length: 130, items: [] });
          const mouth = D + 30 * ls;
          chunk = tubeChunk(tubes++, side, ls, cruiseAt(mouth, probeSeg, probe, t), t);
        }
      }
      const mirror = next() < 0.5;
      const placed: Chunk = { ...chunk, tubeLoops: n >= t.endlessLoopFromBiome ? 1 : 0 };
      if (hasSpan(placed)) lastTube = S + placed.closeOut![1]!;
      add(placed, b, mirror);
    }
  }
  return finishCourse('endless', true, laid, pool2.map(biomeOf), t, t.endlessSpeedStep, capDist, 0);
}
