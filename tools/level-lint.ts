// Static level checks (handoff/sim-spec.md section 10.4, the static part).
// Needs only the level files and the sim's arithmetic helpers (lateral.ts):
// no compileLevel, no step, no bots. The bot checks of 10.4 live in
// sim/test/levels.test.ts (WP7). Also exports the course geometry the level
// tool (tools/migrate-levels.ts) uses, so both measure time and tubes alike.
import {
  cruiseAt, halfWidth, lateralStep, loopTicks, noLaunchAt, tubeK, verticalStep,
} from '../sim/src/lateral';
import {
  BOARDS, type Course, type Item, type LegacyLevel, type LevelData, type Seg, type Tuning,
} from '../sim/src/types';

// ---------------------------------------------------------------- item kinds

export const PICKUPS = new Set(['dollar', 'pearl', 'wax']);
export const POWERUPS = new Set(['foil', 'magnet', 'nitro']);
/** Hazards that stand still (the floor-interval and coin-distance checks). */
export const STATIC = new Set(['rock', 'coral', 'kelp']);
/** Everything that hits (hard or soft). */
/** Hard hazards a coin line may not lead into (rule `lure`). */
export const LURE_HARD = new Set(['rock', 'coral', 'ice', 'surfer', 'jetski']);
export const HAZARDS = new Set(['rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski', 'jelly']);
export const LAUNCHERS = new Set(['ramp', 'vent']);

/** Height of a hazard for "above the row" (sim-spec section 7). */
export function hazardHeight(id: string, t: Tuning): number {
  switch (id) {
    case 'rock': return t.rockHeight;
    case 'coral': return t.coralHeight;
    case 'kelp': return t.kelpHeight;
    case 'ice': return t.iceHeight;
    case 'surfer': return t.surferHeight;
    case 'jetski': return t.finHeight;
    case 'jelly': return t.jellyHigh;
    default: return 0;
  }
}

/** Sideways range [lo, hi] in reference metres a hazard can occupy (moving items: their whole path, sim-spec 7.2). */
export function hazardRange(it: { t: string; x: number }, t: Tuning): [number, number] {
  const W = halfWidth(t);
  const x = it.x * W;
  if (it.t === 'ice') return x < 0 ? [-W, 0] : [0, W];
  if (it.t === 'jetski') {
    const m = t.floorHalf + t.sharkReach;
    return [Math.max(-m, x - t.sharkAmp), Math.min(m, x + t.sharkAmp)];
  }
  if (it.t === 'surfer') return [Math.max(-(W - 1), x - t.surferAmp), Math.min(W - 1, x + t.surferAmp)];
  return [x, x];
}

// ---------------------------------------------------------------- geometry

export interface ChunkShape { id: string; length: number; waveSpeed?: number; radius?: number; closeOut?: number[]; tubeLoops?: number }

/** World layout of a level as compileLevel lays it (sim-spec 4.2), without items. */
export class Geo {
  readonly t: Tuning;
  readonly W: number;
  readonly a: number;
  readonly ls: number;
  readonly segs: Seg[] = [];
  readonly course: Course;
  /** authored start of each chunk */
  readonly start: number[] = [];
  /** authored length of the level */
  readonly total: number;

  constructor(chunks: readonly ChunkShape[], t: Tuning) {
    this.t = t;
    this.W = halfWidth(t);
    this.a = t.floorHalf;
    this.ls = t.lengthScale;
    let S = 0;
    let s0 = 0;
    for (const c of chunks) {
      const ls = this.ls;
      const s1 = s0 + c.length * ls;
      const radius = c.radius ?? t.refRadius;
      const tube = c.closeOut && c.closeOut.length === 2;
      this.segs.push({
        id: c.id, biome: 0, s0, s1, ls,
        speed: (c.waveSpeed ?? t.waveSpeed) * t.speedScale,
        radius, scale: radius / t.refRadius,
        close0: tube ? s0 + c.closeOut![0]! * ls : -1,
        close1: tube ? s0 + c.closeOut![1]! * ls : -1,
        tubeLoops: c.tubeLoops ?? 0,
      });
      this.start.push(S);
      S += c.length;
      s0 = s1;
    }
    this.total = S;
    this.course = {
      id: '', endless: false, length: s0, segs: this.segs, items: [], biomes: [],
      speedStep: t.levelSpeedStep, capDist: 0, par: 0, coinsPlaced: 0, gems: 0, hash: '',
    };
  }

  /** world metres of authored `s` in chunk `ci` */
  ws(ci: number, s: number): number { return this.segs[ci]!.s0 + s * this.ls; }
  /** chunk and local authored s of a world position (last chunk for the very end) */
  at(ws: number): { ci: number; s: number } {
    let ci = 0;
    while (ci < this.segs.length - 1 && ws >= this.segs[ci]!.s1) ci++;
    return { ci, s: (ws - this.segs[ci]!.s0) / this.ls };
  }
  /** cruise speed (m/s) at authored `s` of chunk `ci` */
  cruise(ci: number, s: number): number { return cruiseAt(this.ws(ci, s), this.segs[ci]!, this.course, this.t); }
  cruiseW(ws: number): number { const p = this.at(ws); return this.cruise(p.ci, p.s); }
  k(ci: number, s: number): number { return tubeK(this.ws(ci, s), this.segs[ci]!, this.t); }
  noLaunch(ci: number, s: number): boolean {
    const seg = this.segs[ci]!;
    const w = this.ws(ci, s);
    return noLaunchAt(w, seg, tubeK(w, seg, this.t), this.t);
  }
  /** inside the chunk's own tube span (the `sub` rule of 4.2) */
  inSpan(ci: number, s: number): boolean {
    const seg = this.segs[ci]!;
    const w = this.ws(ci, s);
    return seg.close0 >= 0 && w >= seg.close0 && w < seg.close1;
  }
  /** within `tubeLead` world metres of any tube span (or inside it) */
  nearSpan(ws: number): boolean {
    for (const g of this.segs) {
      if (g.close0 < 0) continue;
      if (ws >= g.close0 - this.t.tubeLead && ws < g.close1 + this.t.tubeLead) return true;
    }
    return false;
  }
  /** ticks of riding at cruise from world `from` until `s` passes world `to` */
  rideTicks(from: number, to: number): number {
    let s = from;
    let n = 0;
    while (s < to && n < 100000) { s += this.cruiseW(s) / this.t.tickHz; n++; }
    return n;
  }
}

/** Largest free sub-interval of the floor [-a, a] left by blocked intervals. */
export function freeGap(blocked: Array<[number, number]>, a: number): number {
  const iv = blocked.map(([lo, hi]) => [Math.max(-a, lo), Math.min(a, hi)] as [number, number])
    .filter(([lo, hi]) => hi > lo).sort((p, q) => p[0] - q[0]);
  let best = 0;
  let edge = -a;
  for (const [lo, hi] of iv) {
    if (lo > edge) best = Math.max(best, lo - edge);
    edge = Math.max(edge, hi);
  }
  return Math.max(best, a - edge);
}

// ---------------------------------------------------------------- flat view of a level

export interface Flat {
  ci: number; ii: number; chunk: string; it: Item;
  /** world s */
  w: number;
  /** reference metres */
  xm: number;
  /** a hazard inside its chunk's tube span (sim-spec 4.2) */
  sub: boolean;
  /** index among the chunk's legacy items, -1 for an added item */
  li: number;
}

export function flatten(level: LevelData, g: Geo): Flat[] {
  const out: Flat[] = [];
  level.chunks.forEach((c, ci) => {
    let li = 0;
    c.items.forEach((it, ii) => {
      out.push({
        ci, ii, chunk: c.id, it, w: g.ws(ci, it.s), xm: it.x * g.W,
        sub: HAZARDS.has(it.t) && g.inSpan(ci, it.s), li: it.add ? -1 : li++,
      });
    });
  });
  return out.sort((p, q) => p.w - q.w || p.ci - q.ci || p.ii - q.ii);
}

/** A launch with no steering from `x0` (ref m) with sideways speed `vx0`; returns the rider's (s, x, h) per tick until landing. */
export function scriptedAir(w0: number, x0: number, vx0: number, vy: number, v: number, t: Tuning, lateTicks = 0, late = 0, lipSide = 0):
Array<{ w: number; x: number; h: number }> {
  const o = { x: x0, vx: vx0 };
  const z = { h: 0, vh: vy };
  const path: Array<{ w: number; x: number; h: number }> = [];
  let w = w0;
  for (let n = 1; n < 1000; n++) {
    if (late && n === lateTicks) z.vh += late;
    lateralStep(o, 0, false, true, 0, 0, t, lipSide);
    verticalStep(z, t);
    w += v / t.tickHz;
    path.push({ w, x: o.x, h: z.h });
    if (z.h <= 0) break;
  }
  return path;
}

/** Rider state on the tick it passes world `w` (the first tick that ends at or past it). */
export function passing(path: Array<{ w: number; x: number; h: number }>, w: number): { w: number; x: number; h: number } | null {
  for (const p of path) if (p.w >= w) return p;
  return null;
}

// ---------------------------------------------------------------- the checks

/** Per-level design numbers of sim-spec 10.3 that the lint checks. */
export interface LintPlan {
  coins: number; leapAll: number;
  /** one coin line at a time: no two water coins within 3 authored metres along and more than 4.5 m apart sideways (a steep climb is one line) */
  single?: boolean;
  /** ramp rows keep the two outer floor slots open (the teaching level): 3 floor hazards instead of 5 */
  openRows?: boolean;
}

export interface Failure {
  rule: string; chunk: string;
  /** index of the item in the output chunk */
  index: number;
  /** legacy index of the item the failure is pinned on, -1 if it is an added item */
  li: number;
  t: string; s: number; msg: string;
  /** every item involved is a legacy item (eligible for exceptions.json) */
  legacyOnly: boolean;
}

export interface ExceptionEntry { level: string; chunk: string; index: number; t: string; s: number; rule: string; reason: string }

const near = (p: Flat, q: Flat, g: Geo): boolean =>
  Math.abs(p.w - q.w) <= 3 * g.ls && Math.abs(p.xm - q.xm) <= 1.5;

/**
 * The static checks of sim-spec 10.4 on one level. `legacy` is the frozen
 * original. Failures listed in `exceptions` (rule, chunk, legacy index) are
 * dropped. Distances: "within 1.5 m of a coin" is 1.5 m sideways and 3
 * authored metres along (the H1 rule of 10.2).
 */
export function lintLevel(level: LevelData, legacy: LegacyLevel, plan: LintPlan, t: Tuning, exceptions: readonly ExceptionEntry[] = []): Failure[] {
  const g = new Geo(level.chunks, t);
  const W = g.W;
  const a = g.a;
  const all = flatten(level, g);
  const fails: Failure[] = [];
  const fail = (rule: string, p: Flat, msg: string, legacyOnly = p.li >= 0): void => {
    fails.push({ rule, chunk: p.chunk, index: p.ii, li: p.li, t: p.it.t, s: p.it.s, msg, legacyOnly });
  };
  const head = all[0] ?? null;
  const levelFail = (rule: string, msg: string): void => {
    fails.push({ rule, chunk: head ? head.chunk : '', index: -1, li: -1, t: '', s: 0, msg, legacyOnly: false });
  };

  // 1. legacy one for one, chunk data unchanged
  if (level.id !== legacy.id || level.name !== legacy.name || level.sky !== legacy.sky || level.water !== legacy.water
    || !!level.dark !== !!legacy.dark || level.format !== 2) levelFail('legacy', 'level header changed');
  if (level.chunks.length !== legacy.chunks.length) levelFail('legacy', 'chunk count changed');
  legacy.chunks.forEach((lc, ci) => {
    const c = level.chunks[ci];
    if (!c) return;
    if (c.id !== lc.id || c.length !== lc.length || c.waveSpeed !== lc.waveSpeed || c.radius !== lc.radius
      || c.weight !== lc.weight || JSON.stringify(c.closeOut) !== JSON.stringify(lc.closeOut)) levelFail('legacy', `chunk ${lc.id} data changed`);
    const kept = c.items.filter((it) => !it.add);
    if (kept.length !== lc.items.length) levelFail('legacy', `chunk ${lc.id}: ${kept.length} legacy items, want ${lc.items.length}`);
    lc.items.forEach((li, i) => {
      const k = kept[i];
      if (!k || k.t !== li.t || k.s !== li.s || !!k.air !== !!li.air || k.text !== li.text || k.len !== li.len) {
        levelFail('legacy', `chunk ${lc.id} legacy item ${i} (${li.t}@${li.s}) not kept`);
      }
    });
  });

  // pearls, coins, leaping sharks
  const pearls = all.filter((p) => p.it.t === 'pearl').map((p) => p.it.gem);
  const want = [0, 1, 2, 3, 4, 5];
  if (JSON.stringify([...pearls].sort((x, y) => (x ?? -1) - (y ?? -1))) !== JSON.stringify(want)) levelFail('gems', `pearl numbers ${JSON.stringify(pearls)}`);
  const coins = all.filter((p) => p.it.t === 'dollar').length;
  if (Math.abs(coins - plan.coins) > 0.1 * plan.coins) levelFail('coins', `${coins} coins, target ${plan.coins}`);
  const leaps = all.filter((p) => p.it.t === 'jetski' && p.it.leap);
  if (leaps.length !== plan.leapAll) levelFail('sharks', `${leaps.length} leaping sharks, want ${plan.leapAll}`);

  // rows: ramp rows (static hazards on the row 18 world m past a ramp) and wall rows (3+ static hazards at one s on one wall)
  const ramps = all.filter((p) => p.it.t === 'ramp');
  const rowOf = new Map<Flat, number>();
  const rows: Array<{ w: number; kind: string; p: Flat }> = [];
  for (const r of ramps) {
    const rw = r.w + 18;
    const row = all.filter((p) => STATIC.has(p.it.t) && Math.abs(p.w - rw) < 0.05 && Math.abs(p.xm) <= a);
    for (const p of row) rowOf.set(p, rw);
    rows.push({ w: rw, kind: 'ramp', p: r });
    const want = plan.openRows ? 3 : 5;
    if (row.length < want) fail('ramp', r, `ramp row has ${row.length} floor hazards, want ${want}`);
  }
  const wallGroups = new Map<string, Flat[]>();
  for (const p of all) {
    if (!STATIC.has(p.it.t) || !p.it.add || Math.abs(p.xm) <= a) continue;
    const key = `${Math.round(p.w * 100)}:${p.xm < 0 ? -1 : 1}`;
    wallGroups.set(key, [...(wallGroups.get(key) ?? []), p]);
  }
  for (const grp of wallGroups.values()) if (grp.length >= 3) rows.push({ w: grp[0]!.w, kind: 'wall', p: grp[0]! });
  rows.sort((p, q) => p.w - q.w);
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1]!;
    const q = rows[i]!;
    const top = g.cruiseW(p.w) * t.nitroMul;
    if (q.w - p.w < 0.9 * top) fail('rows', q.p, `${q.kind} row ${((q.w - p.w) / top).toFixed(2)} s after a ${p.kind} row at top speed`);
    if (p.kind === 'wall' && q.kind === 'wall' && q.w - p.w < 2.5 * g.cruiseW(p.w)) fail('rows', q.p, 'two wall rows within 2.5 s');
    if (p.kind !== q.kind && q.w - p.w < 1.5 * g.cruiseW(p.w)) fail('rows', q.p, 'wall row within 1.5 s of a ramp row');
  }
  for (const grp of wallGroups.values()) {
    if (grp.length < 3) continue;
    const p = grp[0]!;
    if (g.k(p.ci, p.it.s) > 0) fail('rows', p, 'wall row where a tube forms');
  }

  // 2. a free floor interval 3 m wide through every 1.5 s of travel (static hazards, outside ramp rows)
  const floor = all.filter((p) => STATIC.has(p.it.t) && !p.sub && !rowOf.has(p));
  for (let i = 0; i < floor.length; i++) {
    const p = floor[i]!;
    const L = 1.5 * g.cruiseW(p.w);
    const win: Flat[] = [];
    for (let j = i; j < floor.length && floor[j]!.w <= p.w + L; j++) win.push(floor[j]!);
    const bl = win.map((q) => {
      const hw = t.hitHalfWidth / g.segs[q.ci]!.scale;
      return [q.xm - hw, q.xm + hw] as [number, number];
    });
    if (freeGap(bl, a) < 3) {
      const last = win[win.length - 1]!;
      fail('floor', last, `no free floor interval of 3 m from ${p.chunk}@${p.it.s} to ${last.chunk}@${last.it.s}`, win.every((q) => q.li >= 0));
    }
  }

  // 2a. no lure: no water coin in a hard hazard's hit lane in the last 0.25 s before it (or 2 m past it),
  // so a player who follows the coins never rides into the hazard (beta: a first player wiped there)
  for (const h of all) {
    if (!LURE_HARD.has(h.it.t) || h.it.air || h.sub) continue;
    const sc = g.segs[h.ci]!.scale;
    const reach = 0.25 * g.cruiseW(h.w);
    for (const c of all) {
      if (c.it.t !== 'dollar' || c.it.air || g.inSpan(c.ci, c.it.s) || c.w < h.w - reach || c.w > h.w + 2 * g.ls) continue;
      if (Math.abs(c.xm - h.xm) >= t.hitHalfWidth / sc + 0.4) continue;
      // a ramp in the coin's lane before the hazard launches the rider over it: that line is the way
      if (all.some((r) => r.it.t === 'ramp' && r.w >= c.w - 0.5 && r.w <= h.w && Math.abs(r.xm - c.xm) <= t.rampHalfWidth)) continue;
      fail('lure', c, `coin leads into the ${h.it.t} at ${h.chunk}:${h.it.s}`);
    }
  }

  // 2b. single-line levels: never two coin lines side by side on the open water
  if (plan.single) {
    // (a lone marker coin on a lip, where a lip line launches, is not a line)
    const water = all.filter((p) => p.it.t === 'dollar' && !p.it.air && !g.inSpan(p.ci, p.it.s) && Math.abs(p.it.x) < 1);
    for (let i = 0; i < water.length; i++) {
      const p = water[i]!;
      for (let j = i + 1; j < water.length; j++) {
        const q = water[j]!;
        if (q.w - p.w > 3 * g.ls) break;
        if (Math.abs(q.xm - p.xm) > 4.5) {
          fail('lines', q, `${q.chunk}:${q.it.s} is a second coin line ${Math.abs(q.xm - p.xm).toFixed(1)} m beside ${p.chunk}:${p.it.s}`, p.li >= 0 && q.li >= 0);
        }
      }
    }
  }

  // 3. no hazard near a coin it did not sit on in the original
  const legacyTh = new Map<Flat, number>();
  for (const p of all) {
    if (p.li < 0) continue;
    const li = legacy.chunks[p.ci]!.items[p.li];
    if (li) legacyTh.set(p, li.th);
  }
  const satOn = (h: Flat, c: Flat): boolean => {
    const th = legacyTh.get(h);
    const tc = legacyTh.get(c);
    return th !== undefined && tc !== undefined && h.ci === c.ci && Math.abs(h.it.s - c.it.s) <= 3 && Math.abs(th - tc) <= 12;
  };
  const coinsOnWater = all.filter((p) => PICKUPS.has(p.it.t) && !p.it.air);
  for (const h of all) {
    if (!STATIC.has(h.it.t) || h.sub) continue;
    for (const c of coinsOnWater) {
      if (!near(h, c, g) || satOn(h, c)) continue;
      fail('coin', h.li >= 0 ? h : c, `${h.it.t}@${h.chunk}:${h.it.s} is ${Math.abs(h.xm - c.xm).toFixed(2)} m beside ${c.it.t}@${c.chunk}:${c.it.s}`,
        h.li >= 0 && c.li >= 0);
    }
  }

  // 4. leaping sharks: 1.6 s from launchers, tube mouths and each other; 5. no added hazard in the last 60 m
  const lipLaunches = all.filter((p) => p.it.add && p.it.t === 'dollar' && !p.it.air && Math.abs(p.it.x) === 1
    && all.some((q) => q.it.add && q.it.air && q.w > p.w && q.w - p.w < g.cruiseW(p.w)));
  const launchW = [...all.filter((p) => LAUNCHERS.has(p.it.t)), ...lipLaunches].map((p) => p.w);
  const mouths = g.segs.filter((s) => s.close0 >= 0).map((s) => s.close0);
  for (const p of leaps) {
    const d = 1.6 * g.cruiseW(p.w);
    for (const w of [...launchW, ...mouths]) if (Math.abs(w - p.w) < d) fail('shark', p, 'leaping shark within 1.6 s of a launcher or tube mouth');
    for (const q of leaps) if (q !== p && q.w > p.w && q.w - p.w < d) fail('shark', q, 'two leaping sharks within 1.6 s');
  }
  const endW = g.course.length - 60 * g.ls;
  for (const p of all) if (p.it.add && HAZARDS.has(p.it.t) && p.w > endW) fail('end', p, 'added hazard in the last 60 authored metres');

  // 6. launchers can fire; added ones keep tubeLead from a span
  for (const p of all) {
    if (!LAUNCHERS.has(p.it.t)) continue;
    if (g.noLaunch(p.ci, p.it.s)) fail('launch', p, 'launcher where it cannot fire');
    if (p.it.add && g.nearSpan(p.w)) fail('launch', p, 'added launcher within tubeLead of a tube');
  }
  for (const p of lipLaunches) {
    if (g.noLaunch(p.ci, p.it.s) || g.nearSpan(p.w)) fail('launch', p, 'lip line launches where it cannot fire');
  }

  // 7. ramps: pop 0.95 / 1.0 / 1.2, perfect and not, at 0.75 and 1.0 x cruise
  const airCoins = all.filter((p) => p.it.air && PICKUPS.has(p.it.t));
  for (const r of ramps) {
    const rw = r.w + 18;
    const row = all.filter((p) => rowOf.get(p) === rw);
    const rowH = Math.max(0, ...row.map((p) => hazardHeight(p.it.t, t)));
    const cruise = g.cruiseW(r.w);
    const mine = airCoins.filter((c) => c.it.t === 'dollar' && Math.abs(c.xm - r.xm) < 0.01 && c.w > r.w && c.w < r.w + 1.5 * cruise);
    if (mine.length !== 5) fail('ramp', r, `ramp has ${mine.length} air coins, want 5`);
    // landing: no hazard within 2 m sideways of the ramp's line from the row to 1.5 s past the ramp
    for (const h of all) {
      if (!HAZARDS.has(h.it.t) || h.sub || h.w <= rw + 0.05 || h.w > r.w + 1.5 * cruise) continue;
      const [lo, hi] = hazardRange({ t: h.it.t, x: h.it.x }, t);
      if (r.xm >= lo - 2 && r.xm <= hi + 2) fail('ramp', r, `landing not clear: ${h.it.t}@${h.chunk}:${h.it.s}`);
    }
    for (const pop of [0.95, 1.0, 1.2]) {
      for (const mul of [0.75, 1.0]) {
        const vy = t.rampVy * pop;
        const v = cruise * mul;
        const variants: Array<[string, number, number, number]> = [['plain', vy, 0, 0], ['perfect', vy * t.perfectMul, 0, 0], ['late perfect', vy, t.perfectLateTicks, (t.perfectMul - 1) * vy]];
        for (const [name, vy0, lt, lv] of variants) {
          const path = scriptedAir(r.w, r.xm, 0, vy0, v, t, lt, lv);
          const over = passing(path, rw);
          if (!over || over.h < rowH) fail('ramp', r, `${name} pop ${pop} at ${mul} x cruise is not above the row`);
          let got = 0;
          for (const c of mine) {
            const q = passing(path, c.w);
            if (q && q.h >= t.airPickMinH && Math.abs(q.x - c.xm) <= t.airPickHalfWidth) got++;
          }
          if (got < 4) fail('ramp', r, `${name} pop ${pop} at ${mul} x cruise collects ${got} of 5 air coins`);
          if (name === 'plain' && pop === 1 && mul === 1 && got < 5) fail('air', r, `a straight ramp launch collects ${got} of 5 air coins`);
        }
      }
    }
    // a pearl above the arc is collected by a perfect launch
    for (const c of airCoins.filter((c) => c.it.t === 'pearl' && c.it.add && Math.abs(c.xm - r.xm) < 0.01 && c.w > r.w && c.w < r.w + 1.5 * cruise)) {
      const q = passing(scriptedAir(r.w, r.xm, 0, t.rampVy * t.perfectMul, cruise, t), c.w);
      if (!q || q.h < t.airPickMinH) fail('ramp', c, 'pearl above the ramp is not reached by a perfect launch');
    }
  }

  // 8. every launcher's air coins are collected by a scripted launch with no steering
  for (const vnt of all.filter((p) => p.it.t === 'vent')) {
    const v = g.cruiseW(vnt.w);
    const path = scriptedAir(vnt.w, vnt.xm, 0, t.ventVy, v, t);
    const span = path[path.length - 1]!.w;
    const mine = airCoins.filter((c) => c.w > vnt.w && c.w <= vnt.w + 20 * g.ls && Math.abs(c.xm - vnt.xm) < 0.01);
    for (const c of mine) {
      const q = passing(path, c.w);
      if (!q || c.w > span || q.h < t.airPickMinH || Math.abs(q.x - c.xm) > t.airPickHalfWidth) fail('air', c, `vent coin not collected by a straight vent launch`, c.li >= 0);
    }
  }
  for (const lp of lipLaunches) {
    const side = lp.it.x < 0 ? -1 : 1;
    const v = g.cruiseW(lp.w);
    const path = scriptedAir(lp.w, side * W, -side * t.lipKick, t.lipVy, v, t, 0, 0, side);
    const mine = airCoins.filter((c) => c.it.add && c.w > lp.w && c.w < lp.w + v * 0.9 && c.xm * side > 0);
    for (const c of mine) {
      const q = passing(path, c.w);
      if (!q || q.h < t.airPickMinH || Math.abs(q.x - c.xm) > t.airPickHalfWidth) fail('air', c, 'lip line air coin not collected by a straight lip launch');
    }
  }

  // 9. every tube lasts 1.6 Longboard standing loops
  const lb = BOARDS.find((b) => b.id === 'longboard')!;
  const tl = { ...t, steerSpeed: t.steerSpeed * lb.turn };
  const loop = loopTicks(a, 1, false, tl);
  g.segs.forEach((seg) => {
    if (seg.close0 < 0) return;
    const n = g.rideTicks(seg.close0, seg.close1);
    if (n < 1.6 * loop) {
      fails.push({ rule: 'tube', chunk: seg.id, index: -1, li: -1, t: '', s: 0, msg: `tube ${n} ticks < 1.6 x ${loop}`, legacyOnly: false });
    }
  });

  return fails.filter((f) => !exceptions.some((e) => e.level === level.id && e.chunk === f.chunk && e.index === f.li && e.rule === f.rule && f.li >= 0));
}

// ---------------------------------------------------------------- compiled courses (Endless, sim-spec 11)

export interface CourseFailure { rule: string; s: number; msg: string }

/** Segment index holding world `s` (the last one past the end). */
function segIndex(c: Course, s: number): number {
  let lo = 0;
  let hi = c.segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (c.segs[mid]!.s0 <= s) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * The checks of sim-spec 10.4 that concern time, on a compiled course (built
 * for Endless, where chunks are stretched and mirrored and joined in any
 * order): a free floor interval of 3 m through every 1.5 s, rows 0.9 s apart
 * at top speed, leaping sharks 1.6 s from launchers, tube mouths and each
 * other, ramp flights (over the row with pop 0.95 to 1.2, plain, perfect and
 * late perfect, at 0.75 and 1.0 x cruise, and a clear landing), and every tube
 * 1.6 Longboard standing loops long. Times are at `cruiseAt` and multiplied
 * by `slack` (`endlessLintSlack` for Endless). Ramp air coins are counted, not
 * failed: `airCoins` lists ramps whose straight flight collects fewer than 4.
 */
export function lintCourse(c: Course, t: Tuning, slack = 1): { fails: CourseFailure[]; airCoins: Array<{ s: number; got: number }> } {
  const W = halfWidth(t);
  const a = t.floorHalf;
  const fails: CourseFailure[] = [];
  const airShort: Array<{ s: number; got: number }> = [];
  const segOf = (s: number): Seg => c.segs[segIndex(c, s)]!;
  const cruise = (s: number): number => cruiseAt(s, segOf(s), c, t);
  const items = c.items.filter((it) => !it.sub);
  const stat = items.filter((it) => STATIC.has(it.t));

  // rows: ramp rows (18 authored-at-3.5 metres past a ramp, scaled with the chunk) and wall rows (3+ on one wall at one s)
  const ramps = items.filter((it) => it.t === 'ramp');
  const inRow = new Set<object>();
  const rows: Array<{ s: number; kind: string }> = [];
  const rampRow = new Map<object, { s: number; row: typeof stat }>();
  for (const r of ramps) {
    const rs = r.s + 18 * segOf(r.s).ls / t.lengthScale;
    const row = stat.filter((h) => Math.abs(h.s - rs) < 0.05 && Math.abs(h.x) <= a);
    if (row.length === 0) continue; // the transition chunk's ramp has no row
    for (const h of row) inRow.add(h);
    rows.push({ s: rs, kind: 'ramp' });
    rampRow.set(r, { s: rs, row });
  }
  const groups = new Map<string, typeof stat>();
  for (const h of stat) {
    if (Math.abs(h.x) <= a) continue;
    const key = `${Math.round(h.s * 100)}:${h.x < 0 ? -1 : 1}`;
    groups.set(key, [...(groups.get(key) ?? []), h]);
  }
  for (const g of groups.values()) if (g.length >= 3) rows.push({ s: g[0]!.s, kind: 'wall' });
  rows.sort((p, q) => p.s - q.s);
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1]!;
    const q = rows[i]!;
    const top = cruise(p.s) * t.nitroMul;
    if (q.s - p.s < 0.9 * slack * top) fails.push({ rule: 'rows', s: q.s, msg: `${q.kind} row ${((q.s - p.s) / top).toFixed(2)} s after a ${p.kind} row at top speed` });
  }

  // free floor interval
  const floor = stat.filter((h) => !inRow.has(h));
  for (let i = 0; i < floor.length; i++) {
    const p = floor[i]!;
    const L = 1.5 * slack * cruise(p.s);
    const bl: Array<[number, number]> = [];
    for (let j = i; j < floor.length && floor[j]!.s <= p.s + L; j++) {
      const q = floor[j]!;
      const hw = t.hitHalfWidth / segOf(q.s).scale;
      bl.push([q.x - hw, q.x + hw]);
    }
    if (freeGap(bl, a) < 3) fails.push({ rule: 'floor', s: p.s, msg: `no free floor interval of 3 m in ${(1.5 * slack).toFixed(2)} s from ${p.t}@${p.s.toFixed(1)}` });
  }

  // leaping sharks
  const leaps = items.filter((it) => it.t === 'jetski' && it.leap);
  const coinsAir = items.filter((it) => it.air && PICKUPS.has(it.t));
  const lipLaunch = items.filter((it) => it.t === 'dollar' && !it.air && Math.abs(it.x) >= W - 0.01
    && coinsAir.some((q) => q.s > it.s && q.s - it.s < cruise(it.s) && q.x * it.x > 0));
  const launchS = [...items.filter((it) => LAUNCHERS.has(it.t)), ...lipLaunch].map((it) => it.s);
  const mouths = c.segs.filter((g) => g.close0 >= 0).map((g) => g.close0);
  for (const p of leaps) {
    const d = 1.6 * slack * cruise(p.s);
    for (const s of [...launchS, ...mouths]) if (Math.abs(s - p.s) < d) fails.push({ rule: 'shark', s: p.s, msg: `leaping shark ${(Math.abs(s - p.s) / cruise(p.s)).toFixed(2)} s from a launcher or tube mouth` });
    for (const q of leaps) if (q !== p && q.s > p.s && q.s - p.s < d) fails.push({ rule: 'shark', s: q.s, msg: 'two leaping sharks too close' });
  }

  // ramp flights
  for (const r of ramps) {
    const rr = rampRow.get(r);
    if (!rr) continue;
    const rowH = Math.max(0, ...rr.row.map((h) => hazardHeight(h.t, t)));
    const v0 = cruise(r.s);
    for (const h of items) {
      if (!HAZARDS.has(h.t) || h.s <= rr.s + 0.05 || h.s > r.s + 1.5 * slack * v0) continue;
      const [lo, hi] = hazardRange({ t: h.t, x: h.x / W }, t);
      if (r.x >= lo - 2 && r.x <= hi + 2) fails.push({ rule: 'ramp', s: r.s, msg: `landing not clear: ${h.t}@${h.s.toFixed(1)}` });
    }
    const mine = coinsAir.filter((q) => q.t === 'dollar' && Math.abs(q.x - r.x) < 0.01 && q.s > r.s && q.s < r.s + 1.5 * v0);
    for (const pop of [0.95, 1.0, 1.2]) {
      for (const mul of [0.75, 1.0]) {
        const vy = t.rampVy * pop;
        const v = v0 * mul;
        for (const [name, vy0, lt, lv] of [['plain', vy, 0, 0], ['perfect', vy * t.perfectMul, 0, 0], ['late perfect', vy, t.perfectLateTicks, (t.perfectMul - 1) * vy]] as Array<[string, number, number, number]>) {
          const path = scriptedAir(r.s, r.x, 0, vy0, v, t, lt, lv);
          const over = passing(path, rr.s);
          if (!over || over.h < rowH) fails.push({ rule: 'ramp', s: r.s, msg: `${name} pop ${pop} at ${mul} x cruise is not above the row` });
          if (name === 'plain' && pop === 1 && mul === 1) {
            let got = 0;
            for (const q of mine) {
              const p = passing(path, q.s);
              if (p && p.h >= t.airPickMinH && Math.abs(p.x - q.x) <= t.airPickHalfWidth) got++;
            }
            if (got < 4) airShort.push({ s: r.s, got });
          }
        }
      }
    }
  }

  // tubes: 1.6 Longboard standing loops at cruise
  const lb = BOARDS.find((b) => b.id === 'longboard')!;
  const loop = loopTicks(a, 1, false, { ...t, steerSpeed: t.steerSpeed * lb.turn });
  for (const g of c.segs) {
    if (g.close0 < 0) continue;
    let s = g.close0;
    let n = 0;
    while (s < g.close1 && n < 100000) { s += cruiseAt(s, g, c, t) / t.tickHz; n++; }
    if (n < 1.6 * loop) fails.push({ rule: 'tube', s: g.close0, msg: `tube ${g.id} lasts ${n} ticks < 1.6 x ${loop}` });
  }
  return { fails, airCoins: airShort };
}
