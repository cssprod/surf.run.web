// Level conversion, format 1 -> format 2 (handoff/sim-spec.md section 10).
//
// A pure function of levels/legacy/<id>.json, levels/overrides.json and the
// tuning: no clock, no random numbers; where a choice is needed it uses
// fnv1a32(chunk.id + ':' + itemIndex). Coins hung on an air arc or a tube
// spiral use the sim's own path helpers (lateral.ts) and cruise arithmetic.
// No legacy item is ever moved along s, removed or renamed: with `add` items
// removed every chunk holds the original items one for one, in order
// (sim/test/migrate.test.ts proves it).
//
// Write the files: `npm run levels` (runs sim/test/migrate.test.ts with
// LEVELS_WRITE=1, which calls writeLevels). Without it the test only checks
// that the files on disk are exactly what this tool produces.
import fs from 'node:fs';
import path from 'node:path';
import { fnv1a32 } from '../sim/src/hash';
import { lipArcX, loopX, verticalStep } from '../sim/src/lateral';
import {
  DEFAULT_TUNING, type Chunk, type Item, type LegacyChunk, type LegacyItem, type LegacyLevel, type LevelData, type Tuning,
} from '../sim/src/types';
import {
  Geo, HAZARDS, PICKUPS, POWERUPS, STATIC, freeGap, hazardRange, lintLevel, type ExceptionEntry, type LintPlan,
} from './level-lint';

// ---------------------------------------------------------------- design data (sim-spec 10.1, 10.3)

/** Level order of the registry (CAMPAIGN then BONUS). The level index feeds rule 3 of 10.2. */
export const LEVEL_IDS = ['sunset-cove', 'coral-shallows', 'bioluminescent-night', 'hurricane-alley', 'arctic-fjord', 'lava-tubes'];

/** Required loops per tube chunk (10.1); absent = 0. */
export const TUBE_LOOPS: Record<string, number> = { 'storm-close': 1, 'arctic-close': 1, 'lava-close': 1 };

/** The enrichment table of sim-spec 10.3. Starting values; the lint is the acceptance. */
export interface Plan extends LintPlan {
  ramps: number; wallRows: number;
  /** added fins (plain and leaping) and how many of them leap */
  sharks: number; sharkLeaps: number;
  lipLines: number;
  /** static hazard id of the wall rows (owner art of the biome) */
  wallId: string;
  /** floor jelly (Bioluminescent Night) */
  jelly: number;
  /** share of the level before the first ramp part (absent = 0): the first levels keep their opening ramp-free */
  rampFrom?: number;
}
/**
 * `single` (LintPlan): one coin line at a time. The first three levels never
 * show two lines side by side; there the coin budget is spent on making the one
 * line longer (`lineExtend`) instead of a second line on the floor
 * (`floorTrail`, from Hurricane Alley on).
 */
export const PLAN: Record<string, Plan> = {
  'sunset-cove': { ramps: 3, wallRows: 0, sharks: 2, sharkLeaps: 1, leapAll: 1, lipLines: 2, coins: 250, single: true, wallId: 'rock', jelly: 0, openRows: true, rampFrom: 0.25 },
  'coral-shallows': { ramps: 4, wallRows: 4, sharks: 2, sharkLeaps: 1, leapAll: 1, lipLines: 3, coins: 270, single: true, wallId: 'coral', jelly: 0, rampFrom: 0.1 },
  'bioluminescent-night': { ramps: 3, wallRows: 4, sharks: 2, sharkLeaps: 1, leapAll: 1, lipLines: 2, coins: 240, single: true, wallId: 'coral', jelly: 3 },
  'hurricane-alley': { ramps: 4, wallRows: 5, sharks: 0, sharkLeaps: 0, leapAll: 2, lipLines: 3, coins: 320, wallId: 'rock', jelly: 0 },
  'arctic-fjord': { ramps: 4, wallRows: 5, sharks: 2, sharkLeaps: 2, leapAll: 2, lipLines: 3, coins: 345, wallId: 'rock', jelly: 0 },
  'lava-tubes': { ramps: 2, wallRows: 4, sharks: 2, sharkLeaps: 1, leapAll: 1, lipLines: 2, coins: 255, wallId: 'rock', jelly: 0 },
};

/** Ramp air coins: flight times after the ramp (10.3). */
const RAMP_COIN_T = [0.15, 0.275, 0.4, 0.525, 0.65];
/** Ramp pearl: flight time past a plain ramp landing, reached only by a perfect launch. */
const RAMP_PEARL_T = 1.05;
/** Lip line air coins: flight times after the lip (first at 0.1 s as rule 5a). */
const LIP_COIN_T = [0.1, 0.35, 0.6];
const WALL_FRACS = [0.18, 0.38, 0.58, 0.78];
const SLOTS = [-2, -1, 0, 1, 2];
/** Hard hazards a coin line may not lead into (unlure), and its numbers: seconds of approach bent, metres passed clear of the centre (reference scale). */
const LURE_HAZARDS = new Set(['rock', 'coral', 'ice', 'surfer', 'jetski']);
export const LURE = { reach: 0.6, clear: 2.2 };
/** Seconds before a ramp (at the cruise speed) where its lead-in coins lie (rampLeadIn). */
const RAMP_LEAD_T = [0.15, 0.35, 0.55];

// ---------------------------------------------------------------- types

export interface Override { add?: Item[]; remove?: number[]; x?: Record<string, number> }
export type Overrides = Record<string, Override>;

/** One item of the output while it is being built. */
interface Node {
  ci: number; it: Item;
  /** legacy index in the chunk, -1 for added */
  li: number;
  /** what made it (added items) or which rule placed it (legacy) */
  role: string;
  /** legacy angle */
  th: number;
  /** placed by rule H1 (a ramp site candidate) */
  h1?: boolean;
  /** side of the nearest run (rules 3, 4, H3), 0 if not set */
  side: number;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000 + 0;
const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;

// ---------------------------------------------------------------- the conversion

class LevelBuild {
  readonly t: Tuning;
  readonly g: Geo;
  readonly W: number;
  readonly a: number;
  readonly seam: number;
  readonly nodes: Node[] = [];
  readonly exceptions: ExceptionEntry[] = [];
  readonly plan: Plan;
  /** ramp rows: world s of the row, ramp node */
  readonly rampRows: Array<{ w: number; ramp: Node }> = [];
  readonly wallRows: Array<{ w: number; side: number }> = [];
  readonly lipLines: Array<{ w: number; side: number; top: Node }> = [];
  readonly sharkW: number[] = [];

  constructor(readonly L: LegacyLevel, readonly index: number, readonly ov: Overrides, t: Tuning) {
    this.t = t;
    this.g = new Geo(L.chunks.map((c) => ({ ...c, tubeLoops: TUBE_LOOPS[c.id] ?? 0 })), t);
    this.W = this.g.W;
    this.a = this.g.a;
    this.seam = t.floorHalf / this.W;
    this.plan = PLAN[L.id]!;
  }

  // ------------------------------------------------ helpers
  w(n: Node): number { return this.g.ws(n.ci, n.it.s); }
  xm(n: Node): number { return n.it.x * this.W; }
  m(th: number): number {
    const v = th <= 90 ? this.seam * th / 90 : this.seam + (1 - this.seam) * (th - 90) / 60;
    return Math.min(1, v);
  }
  slot(j: number): number { return r3(j * 2 * this.t.hitHalfWidth / this.W); }
  sub(n: Node): boolean { return HAZARDS.has(n.it.t) && this.g.inSpan(n.ci, n.it.s); }
  /** a static hazard (not sub) within 1.5 m sideways and 3 authored m of (w, xm) */
  hazardNear(w: number, xm: number, skip?: Node): boolean {
    for (const n of this.nodes) {
      if (n === skip || !STATIC.has(n.it.t) || this.sub(n)) continue;
      if (Math.abs(this.w(n) - w) <= 3 * this.g.ls && Math.abs(this.xm(n) - xm) <= 1.5) return true;
    }
    return false;
  }
  /** a pickup on the water within 1.5 m sideways and 3 authored m */
  pickupNear(w: number, xm: number, legacyOnly = false): boolean {
    for (const n of this.nodes) {
      if (!(PICKUPS.has(n.it.t) || POWERUPS.has(n.it.t)) || n.it.air) continue;
      if (legacyOnly && n.li < 0) continue;
      if (Math.abs(this.w(n) - w) <= 3 * this.g.ls && Math.abs(this.xm(n) - xm) <= 1.5) return true;
    }
    return false;
  }
  /** any hazard (moving ones by their whole path) within `dx` m of xm, between world w0 and w1 */
  hazardIn(w0: number, w1: number, xm: number, dx: number): boolean {
    for (const n of this.nodes) {
      if (!HAZARDS.has(n.it.t) || this.sub(n)) continue;
      const w = this.w(n);
      if (w < w0 || w > w1) continue;
      const [lo, hi] = hazardRange({ t: n.it.t, x: n.it.x }, this.t);
      if (xm >= lo - dx && xm <= hi + dx) return true;
    }
    return false;
  }
  add(ws: number, it: Omit<Item, 's'>, role: string): Node {
    const p = this.g.at(ws);
    const n: Node = { ci: p.ci, it: { ...it, s: r3(p.s), add: true } as Item, li: -1, role, th: -1, side: 0 };
    this.nodes.push(n);
    return n;
  }
  lastW(): number { return this.g.course.length - 60 * this.g.ls; }
  /** ride ticks from the mouth of chunk ci's span to authored s */
  loopXAt(ci: number, s: number, side: number): number {
    const seg = this.g.segs[ci]!;
    const ticks = this.g.rideTicks(seg.close0, this.g.ws(ci, s));
    return r3(loopX(side * this.a, side, false, ticks, this.t) / this.W);
  }
  arcH(vy: number, ticks: number): number {
    const z = { h: 0, vh: vy };
    for (let i = 0; i < ticks; i++) verticalStep(z, this.t);
    return r2(Math.max(0, z.h));
  }

  // ------------------------------------------------ 10.2 mapping
  mapChunk(c: LegacyChunk, ci: number): void {
    const its = c.items;
    const t = this.t;
    const g = this.g;
    const nodes: Node[] = its.map((li, i) => ({
      ci, li: i, th: li.th, role: '', side: 0,
      it: { t: li.t, s: li.s, x: 0, ...(li.air ? { air: true } : {}), ...(li.text !== undefined ? { text: li.text } : {}), ...(li.len !== undefined ? { len: li.len } : {}) } as Item,
    }));
    this.nodes.push(...nodes);

    // 5a (vent clause) first: an air pickup within 20 m after a legacy vent, or
    // following such a pickup within 12 m, sits on the vent. Those are placed by
    // their vent, so they form no run (rules 2 to 4) and give no side to H3.
    const onVent = new Set<number>();
    {
      let ventS = -Infinity;
      let chainS = -Infinity;
      its.forEach((li, i) => {
        if (li.t === 'vent') { ventS = li.s; chainS = -Infinity; return; }
        if (!PICKUPS.has(li.t)) return;
        if (li.air && ((li.s >= ventS && li.s - ventS <= 20) || li.s - chainS <= 12)) { onVent.add(i); chainS = li.s; }
        else chainS = -Infinity;
      });
    }
    // 2. runs, 3. sides, 4. unfold
    const runs: number[][] = [];
    let lastS = -Infinity;
    its.forEach((li, i) => {
      if (!PICKUPS.has(li.t) || onVent.has(i)) return;
      if (runs.length && li.s - lastS <= 12) runs[runs.length - 1]!.push(i);
      else runs.push([i]);
      lastS = li.s;
    });
    const first = (this.index + ci) % 2 === 0 ? 1 : -1;
    const side: number[] = new Array(its.length).fill(0);
    runs.forEach((run, r) => {
      let sd = r % 2 === 0 ? first : -first;
      // items exactly at th 0 lie on the centre line: they take part in no minimum (deviation, see the report)
      const lined = run.filter((i) => its[i]!.th > 0);
      for (const i of run) {
        side[i] = sd;
        const p = lined.indexOf(i);
        if (p > 0 && p < lined.length - 1) {
          const th = its[i]!.th;
          if (th <= 30 && th < its[lined[p - 1]!]!.th && th <= its[lined[p + 1]!]!.th) sd = -sd;
        }
      }
    });
    const runItems = runs.flat();
    const nearestSide = (s: number): number => {
      let best = -1;
      for (const i of runItems) if (best < 0 || Math.abs(its[i]!.s - s) < Math.abs(its[best]!.s - s)) best = i;
      return best < 0 ? first : side[best]!;
    };

    // H3 first for vents (rule 5a needs their x): everything not a pickup or hazard
    nodes.forEach((n, i) => {
      if (PICKUPS.has(n.it.t) || HAZARDS.has(n.it.t)) return;
      const sd = nearestSide(n.it.s);
      n.it.x = r3(sd * this.m(n.th));
      n.role = 'H3';
      const old = its[i]!.push;
      if (n.it.t === 'gust') n.it.push = r3(sd * Math.sign(old ?? 1) * t.gustPush * Math.abs(old ?? 45) / 45);
      if (n.it.t === 'berg') n.it.push = r3(sd * Math.sign(old ?? 1) * t.bergPush * Math.abs(old ?? 140) / 140);
    });

    // 5. pickups
    let ventX = 0;
    const lipGroup: number[] = [];
    const flushGroup = (): void => {
      if (!lipGroup.length) return;
      const f = its[lipGroup[0]!]!;
      const sd = side[lipGroup[0]!]!;
      const v = g.cruise(ci, f.s);
      for (const i of lipGroup) {
        const dS = (its[i]!.s - f.s) * g.ls;
        const ticks = Math.round((0.1 + dS / v) * t.tickHz);
        nodes[i]!.it.x = r3(sd * (this.W - lipArcX(ticks, t)) / this.W);
        nodes[i]!.it.h = this.arcH(t.lipVy, ticks);
        nodes[i]!.role = 'lip-arc';
      }
      lipGroup.length = 0;
    };
    its.forEach((li, i) => {
      if (li.t === 'vent') ventX = nodes[i]!.it.x;
      if (!PICKUPS.has(li.t)) return;
      const n = nodes[i]!;
      if (li.air) {
        if (onVent.has(i)) {
          flushGroup();
          n.it.x = ventX;
          n.role = 'vent';
          return;
        }
        const prev = lipGroup.length ? its[lipGroup[lipGroup.length - 1]!]! : null;
        if (prev && (li.s - prev.s > 12 || side[i] !== side[lipGroup[0]!])) flushGroup();
        lipGroup.push(i);
        return;
      }
      flushGroup();
      if (g.inSpan(ci, li.s)) { n.it.x = this.loopXAt(ci, li.s, side[i]!); n.role = 'tube'; return; }
      n.it.x = r3(side[i]! * this.m(li.th));
      n.role = 'run';
    });
    flushGroup();

    // 6. hazards: H0, then H3 for everything that is not H1 or H2 (those are placed level-wide, in s order)
    const isPick = (i: number): boolean => PICKUPS.has(its[i]!.t);
    nodes.forEach((n, i) => {
      if (!HAZARDS.has(n.it.t)) return;
      let best = -1;
      its.forEach((p, j) => {
        if (!isPick(j) || Math.abs(p.s - its[i]!.s) > 3 || Math.abs(p.th - its[i]!.th) > 12) return;
        if (best < 0 || Math.abs(p.s - its[i]!.s) < Math.abs(its[best]!.s - its[i]!.s)) best = j;
      });
      if (best >= 0) { n.it.x = nodes[best]!.it.x; n.role = 'H0'; return; }
      if (STATIC.has(n.it.t) && n.th <= 12) { n.role = 'H1'; return; }
      n.role = 'H3';
      n.it.x = r3(nearestSide(n.it.s) * this.m(n.th));
    });
    // H2: a low partner of an H1 hazard
    nodes.forEach((n) => {
      if (n.role !== 'H3' || !STATIC.has(n.it.t) || n.th <= 12 || n.th > 50) return;
      const partner = nodes.some((q) => q.role === 'H1' && Math.abs(q.it.s - n.it.s) <= 4);
      if (partner) n.role = 'H2';
    });
    // 8. sharks: a legacy fin leaps unless it is in the first chunk of its level that has one
    const firstFin = this.L.chunks.findIndex((lc) => lc.items.some((li) => li.t === 'jetski'));
    nodes.forEach((n) => { if (n.it.t === 'jetski') n.it.leap = ci !== firstFin; });
    nodes.forEach((n, i) => { n.side = PICKUPS.has(n.it.t) ? side[i]! : nearestSide(n.it.s); });
  }

  /** H1 and H2 for the whole level, in s order (the floor check spans chunk borders). */
  placeH1(): void {
    const t = this.t;
    const g = this.g;
    const hw = (n: Node): number => t.hitHalfWidth / g.segs[n.ci]!.scale;
    const placed = (): Node[] => this.nodes.filter((n) => STATIC.has(n.it.t) && !this.sub(n) && n.role !== 'H1' && n.role !== 'H2');
    const firstInChunk = new Set<number>();
    const h1 = this.nodes.filter((n) => n.role === 'H1').sort((p, q) => this.w(p) - this.w(q));
    for (const n of h1) {
      const sideOf = (q: Node): number => q.side || 1;
      const partners = this.nodes.filter((q) => q.role === 'H2' && q.ci === n.ci && Math.abs(q.it.s - n.it.s) <= 4
        && !this.nodes.some((o) => o !== n && o.role.startsWith('H1') && o.ci === q.ci && Math.abs(o.it.s - q.it.s) < Math.abs(n.it.s - q.it.s)));
      const hash = fnv1a32(this.L.chunks[n.ci]!.id + ':' + n.li);
      const hashed = (hash % 5) - 2;
      if (this.sub(n)) {
        n.it.x = this.slot(hashed);
        n.role = 'H1+';
        for (const q of partners) { q.it.x = this.slot(this.partnerSlot(hashed, sideOf(q))); q.role = 'H2+'; }
        continue;
      }
      const isFirst = !firstInChunk.has(n.ci);
      firstInChunk.add(n.ci);
      const j0 = isFirst ? 0 : hashed;
      const tries = [j0, j0 + 1, j0 - 1, j0 + 2, j0 - 2].map((j) => ((j + 2 + 5) % 5) - 2);
      const ok = (j: number): boolean => {
        const cand: Array<{ n: Node; x: number }> = [{ n, x: this.slot(j) * this.W }];
        for (const q of partners) cand.push({ n: q, x: this.slot(this.partnerSlot(j, sideOf(q))) * this.W });
        for (const c of cand) {
          for (const p of this.nodes) {
            if (!(PICKUPS.has(p.it.t) || POWERUPS.has(p.it.t)) || p.it.air) continue;
            if (Math.abs(p.it.s - c.n.it.s) <= 3 && p.ci === c.n.ci && Math.abs(this.xm(p) - c.x) <= 1.5) return false;
          }
        }
        // the floor through every 1.5 s window that holds one of them
        const fixed = placed().map((p) => ({ w: this.w(p), lo: this.xm(p) - hw(p), hi: this.xm(p) + hw(p) }));
        const mine = cand.map((c) => ({ w: this.w(c.n), lo: c.x - hw(c.n), hi: c.x + hw(c.n) }));
        const allH = [...fixed, ...mine];
        for (const c of mine) {
          for (const st of allH) {
            const L = 1.5 * g.cruiseW(st.w);
            if (st.w > c.w || c.w > st.w + L) continue;
            const win = allH.filter((h) => h.w >= st.w && h.w <= st.w + L).map((h) => [h.lo, h.hi] as [number, number]);
            if (freeGap(win, this.a) < 3) return false;
          }
        }
        return true;
      };
      let j = tries.find(ok);
      if (j === undefined) {
        j = j0;
        this.exceptions.push({
          level: this.L.id, chunk: this.L.chunks[n.ci]!.id, index: n.li, t: n.it.t, s: n.it.s, rule: 'H1',
          reason: 'no floor slot is clear of the nearby coins and leaves a 3 m free interval; kept the ' + (isFirst ? 'centre' : 'hashed') + ' slot',
        });
      }
      n.it.x = this.slot(j);
      n.role = 'H1+';
      n.h1 = true;
      for (const q of partners) { q.it.x = this.slot(this.partnerSlot(j, sideOf(q))); q.role = 'H2+'; }
    }
    // a partner with no H1 left over (cannot happen with the shipped files) keeps rule H3
    for (const n of this.nodes) if (n.role === 'H2') { n.role = 'H3'; n.it.x = r3((n.side || 1) * this.m(n.th)); }
  }
  partnerSlot(j: number, side: number): number {
    const k = j + side;
    return k >= -2 && k <= 2 ? k : j - side;
  }

  // ------------------------------------------------ 10.3 enrichment
  trailFill(): void {
    const g = this.g;
    this.L.chunks.forEach((_c, ci) => {
      const coins = this.nodes.filter((n) => n.ci === ci && n.li >= 0 && n.it.t === 'dollar' && !n.it.air);
      for (let i = 1; i < coins.length; i++) {
        const p = coins[i - 1]!;
        const q = coins[i]!;
        const gap = q.it.s - p.it.s;
        if (gap <= 0 || gap > 12) continue;
        const s = (p.it.s + q.it.s) / 2;
        const sd = q.side || 1;
        const x = g.inSpan(ci, s) ? this.loopXAt(ci, s, sd) : r3((p.it.x + q.it.x) / 2);
        const ws = g.ws(ci, s);
        if (!g.inSpan(ci, s) && this.hazardNear(ws, x * this.W)) continue;
        this.add(ws, { t: 'dollar', x }, 'trail');
      }
    });
  }

  tubes(): void {
    const g = this.g;
    let firstLoopTube = true;
    let firstTube = true;
    this.L.chunks.forEach((c, ci) => {
      if (!c.closeOut || c.closeOut.length !== 2) return;
      const [c0, c1] = c.closeOut as [number, number];
      const inSpan = this.nodes.filter((n) => n.ci === ci && n.li >= 0 && PICKUPS.has(n.it.t) && !n.it.air && n.it.s >= c0 && n.it.s < c1);
      const last = inSpan[inSpan.length - 1];
      const side = last ? (last.side || 1) : 1;
      for (let s = (last ? last.it.s : c0) + 3.5; s < c1; s += 3.5) {
        this.add(g.ws(ci, s), { t: 'dollar', x: this.loopXAt(ci, s, side) }, 'tube');
      }
      if ((TUBE_LOOPS[c.id] ?? 0) > 0 && firstLoopTube && this.L.id === 'hurricane-alley') {
        this.add(g.ws(ci, c0 - 12), { t: 'wax', x: 0 }, 'shield');
      }
      if ((TUBE_LOOPS[c.id] ?? 0) > 0) firstLoopTube = false;
      if (firstTube && this.L.id === 'coral-shallows') {
        const w0 = g.segs[ci]!.close0;
        this.add(w0 - 3 * g.cruiseW(w0), { t: 'prompt', x: 0, text: 'tube' }, 'prompt');
      }
      firstTube = false;
    });
  }

  /** World positions of every launcher placed so far (vents, ramps, lip launches). */
  launchW(): number[] {
    return [
      ...this.nodes.filter((n) => n.it.t === 'vent' || n.it.t === 'ramp').map((n) => this.w(n)),
      ...this.lipLines.map((l) => l.w),
    ];
  }

  /** A plain fin at the wall foot away from the nearest coins: its sweep (sim-spec 7.2) keeps 1.5 m off every original coin within 1 s, and 1.6 s off launchers. */
  finX(w: number): number | null {
    const g = this.g;
    const v = g.cruiseW(w);
    const p = g.at(w);
    const x = r3(-this.sideNear(p.ci, p.s) * this.seam);
    const [lo, hi] = hazardRange({ t: 'jetski', x }, this.t);
    for (const q of this.nodes) {
      if (!(PICKUPS.has(q.it.t) || POWERUPS.has(q.it.t)) || q.it.air || q.li < 0) continue;
      if (Math.abs(this.w(q) - w) > v) continue;
      if (this.xm(q) >= lo - this.t.hitHalfWidth - 0.5 && this.xm(q) <= hi + this.t.hitHalfWidth + 0.5) return null;
    }
    if (this.launchW().some((l) => Math.abs(l - w) < 1.6 * v)) return null;
    return x;
  }

  sharks(): void {
    const g = this.g;
    const quiet = (w: number, sec: number): boolean => {
      const v = g.cruiseW(w);
      return !this.nodes.some((q) => HAZARDS.has(q.it.t) && !this.sub(q) && Math.abs(this.w(q) - w) <= v * sec);
    };
    if (this.L.id === 'sunset-cove') {
      // a plain fin in cove-stall, one prompted leaping shark in cove-finish with nothing else for 2 s either side (10.3)
      const stall = this.L.chunks.findIndex((c) => c.id === 'cove-stall');
      const fw = this.search(g.ws(stall, 45), (w) => g.at(w).ci === stall && quiet(w, 0.8) && this.finX(w) !== null);
      if (fw === null) throw new Error('sunset-cove: no place for the plain fin');
      this.add(fw, { t: 'jetski', x: this.finX(fw)!, leap: false }, 'fin');
      const fin = this.L.chunks.findIndex((c) => c.id === 'cove-finish');
      const w = this.search(g.ws(fin, 70), (w) => g.at(w).ci === fin && w <= this.lastW() && quiet(w, 2), g.ws(fin, 0), this.lastW());
      if (w === null) throw new Error('sunset-cove: no place for the leaping shark');
      this.add(w, { t: 'jetski', x: 0, leap: true }, 'shark');
      this.add(w - 2 * g.cruiseW(w), { t: 'prompt', x: 0, text: 'shark' }, 'prompt');
      this.sharkW.push(w);
      return;
    }
    const n = this.plan.sharks;
    const plain = n - this.plan.sharkLeaps;
    for (let k = 0; k < n; k++) {
      const leap = k >= plain;
      const target = this.g.course.length * (k + 1) / (n + 1);
      const w = this.search(target, (w) => {
        const v = g.cruiseW(w);
        const p = g.at(w);
        if (p.s < 10 || w > this.lastW() || g.nearSpan(w) || g.nearSpan(w - 1.6 * v) || g.nearSpan(w + 1.6 * v)) return false;
        if (!quiet(w, leap ? 1.0 : 0.8)) return false;
        if (!leap) return this.finX(w) !== null;
        if (this.launchW().some((l) => Math.abs(l - w) < 1.6 * v)) return false;
        if (this.sharkW.some((l) => Math.abs(l - w) < 1.6 * v)) return false;
        return true;
      });
      if (w === null) throw new Error(`${this.L.id}: no place for added shark ${k}`);
      const x = leap ? 0 : this.finX(w)!;
      this.add(w, { t: 'jetski', x, leap }, leap ? 'shark' : 'fin');
      if (leap) this.sharkW.push(w);
    }
  }

  jelly(): void {
    const g = this.g;
    const n = this.plan.jelly;
    for (let k = 0; k < n; k++) {
      const target = this.g.course.length * (k + 1) / (n + 1);
      let x = 0;
      const w = this.search(target, (w) => {
        const v = g.cruiseW(w);
        if (g.at(w).s < 10 || w > this.lastW() || g.nearSpan(w)) return false;
        if (this.nodes.some((q) => HAZARDS.has(q.it.t) && !this.sub(q) && Math.abs(this.w(q) - w) <= v)) return false;
        if (this.sharkW.some((l) => Math.abs(l - w) < 1.6 * v)) return false;
        const j = [0, 1, -1, 2, -2].find((j) => !this.pickupNear(w, this.slot(j) * this.W));
        if (j === undefined) return false;
        x = this.slot(j);
        return true;
      });
      if (w === null) throw new Error(`${this.L.id}: no place for jelly ${k}`);
      this.add(w, { t: 'jelly', x }, 'jelly');
    }
  }

  sideNear(ci: number, s: number): number {
    let best: Node | null = null;
    for (const n of this.nodes) {
      if (n.ci !== ci || n.li < 0 || !PICKUPS.has(n.it.t)) continue;
      if (!best || Math.abs(n.it.s - s) < Math.abs(best.it.s - s)) best = n;
    }
    return best ? (Math.sign(best.it.x) || (best.side || 1)) : 1;
  }

  /** First world position from `target` outward (1 authored m steps, + before -) that passes `ok`. */
  search(target: number, ok: (w: number) => boolean, lo = 0, hi = this.g.course.length): number | null {
    const step = this.g.ls;
    for (let d = 0; d <= this.g.course.length; d += step) {
      for (const w of d === 0 ? [target] : [target + d, target - d]) {
        if (w < lo || w >= hi) continue;
        if (ok(w)) return w;
      }
    }
    return null;
  }

  /** The ramp site checks of 10.3 for a row at world `rw` on slot x (ref m). */
  rampOk(rw: number, xm: number, site: Node | null): boolean {
    const g = this.g;
    const ps = g.at(rw);
    const rampS = r3((site ? site.it.s : r3(ps.s)) - 18 / g.ls);
    if (rampS < 1) return false;
    const rampW = g.ws(ps.ci, rampS);
    const v = g.cruiseW(rampW);
    const pr = { ci: ps.ci, s: rampS };
    if (g.noLaunch(pr.ci, pr.s) || g.nearSpan(rampW) || g.nearSpan(rw)) return false;
    if (rw > this.lastW()) return false;
    // Endless joins chunks in any order: the row keeps half the row spacing (0.45 s at top speed) from the chunk
    // start and the landing stays inside the chunk (sim-spec 11: the time checks hold across joins)
    if (!this.awayFromBorders(rw) || g.at(rampW + 1.5 * v).ci !== ps.ci) return false;
    if (this.rampRows.some((r) => Math.abs(r.w - rw) < 60 * g.ls)) return false;
    if (this.sharkW.some((w) => Math.abs(w - rampW) < 1.6 * v)) return false;
    if (this.launchW().some((w) => Math.abs(w - rampW) < 1.6 * v && w !== rampW)) return false;
    // the row is clear of the original coins on the floor
    for (const n of this.nodes) {
      if (n.li < 0 || !(PICKUPS.has(n.it.t) || POWERUPS.has(n.it.t)) || n.it.air) continue;
      if (Math.abs(this.w(n) - rw) <= 3 * g.ls && Math.abs(this.xm(n)) <= this.a + 1.5) return false;
    }
    // other static hazards right on the row (other than the site itself)
    for (const n of this.nodes) {
      if (n === site || !STATIC.has(n.it.t) || this.sub(n)) continue;
      if (Math.abs(this.w(n) - rw) < 0.5 * g.ls && Math.abs(this.xm(n)) <= this.a) return false;
    }
    // clear landing: no hazard within 2 m of the ramp's line from the row to 1.5 s past the ramp
    if (this.hazardInSkip(rw + 0.05, rampW + 1.5 * v, xm, 2, site)) return false;
    return true;
  }
  /** a row at world `w` is 0.45 s at top speed (cruise x nitroMul) from both borders of its chunk, so rows meet the 0.9 s spacing across any Endless join */
  awayFromBorders(w: number): boolean {
    const g = this.g;
    const p = g.at(w);
    const top = g.cruiseW(w) * this.t.nitroMul;
    const seg = g.segs[p.ci]!;
    return w - seg.s0 >= 0.45 * top && seg.s1 - w >= 0.45 * top;
  }
  hazardInSkip(w0: number, w1: number, xm: number, dx: number, skip: Node | null): boolean {
    for (const n of this.nodes) {
      if (n === skip || !HAZARDS.has(n.it.t) || this.sub(n)) continue;
      const w = this.w(n);
      if (w < w0 || w > w1) continue;
      const [lo, hi] = hazardRange({ t: n.it.t, x: n.it.x }, this.t);
      if (xm >= lo - dx && xm <= hi + dx) return true;
    }
    return false;
  }

  ramps(): void {
    const g = this.g;
    const t = this.t;
    const n = this.plan.ramps;
    const len = g.course.length;
    // the owner (first phone play): the first ramp came far too early; the first levels start their parts later
    const from = len * (this.plan.rampFrom ?? 0);
    for (let k = 0; k < n; k++) {
      const p0 = from + (len - from) * k / n;
      const p1 = from + (len - from) * (k + 1) / n;
      let site: Node | null = null;
      let rw = 0;
      const cands = this.nodes.filter((q) => q.h1 && q.li >= 0).sort((p, q) => this.w(p) - this.w(q));
      for (const q of cands) {
        const w = this.w(q);
        if (w < p0 || w >= p1) continue;
        if (this.rampOk(w, this.xm(q), q)) { site = q; rw = w; break; }
      }
      let id = 'rock';
      let xm = 0;
      if (site) { id = site.it.t; xm = this.xm(site); }
      else {
        const w = this.search((p0 + p1) / 2, (w) => this.rampOk(w, 0, null), p0, p1);
        if (w === null) throw new Error(`${this.L.id}: no ramp site in part ${k}`);
        rw = w;
      }
      const x = r3(xm / this.W);
      // the row: all five floor slots (the site's own hazard is already on one)
      let rowS = site ? site.it.s : -1;
      for (const j of SLOTS) {
        if (site && Math.abs(this.slot(j) - site.it.x) < 0.001) continue;
        if (this.plan.openRows && Math.abs(j) === 2) continue;
        const q = this.add(rw, { t: id, x: this.slot(j) }, 'ramp-row');
        if (rowS < 0) rowS = q.it.s;
        q.it.s = rowS;
      }
      const rowCi = site ? site.ci : g.at(rw).ci;
      const ramp: Node = { ci: rowCi, it: { t: 'ramp', s: r3(rowS - 18 / g.ls), x, add: true }, li: -1, role: 'ramp', th: -1, side: 0 };
      this.nodes.push(ramp);
      const v = g.cruiseW(this.w(ramp));
      for (const ft of RAMP_COIN_T) {
        const ticks = Math.round(ft * t.tickHz);
        this.add(this.w(ramp) + v * ft, { t: 'dollar', x, air: true, h: this.arcH(t.rampVy, ticks) }, 'ramp-coin');
      }
      this.rampRows.push({ w: this.w(ramp) + 18, ramp });
    }
    this.rampRows.sort((p, q) => p.w - q.w);
  }

  wallRowsPlace(): void {
    const g = this.g;
    const n = this.plan.wallRows;
    const len = g.course.length;
    let side = this.index % 2 === 0 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const p0 = len * k / n;
      const p1 = len * (k + 1) / n;
      const xs = WALL_FRACS.map((f) => side * (this.a + f * (this.W - this.a)));
      const ok = (w: number): boolean => {
        const v = g.cruiseW(w);
        const p = g.at(w);
        if (p.s < 5 || w > this.lastW() || g.k(p.ci, p.s) > 0 || g.nearSpan(w) || !this.awayFromBorders(w)) return false;
        if (this.rampRows.some((r) => Math.abs(r.w - w) < 1.5 * v)) return false;
        if (this.wallRows.some((r) => Math.abs(r.w - w) < 2.5 * v)) return false;
        if (this.sharkW.some((s) => Math.abs(s - w) < 1.6 * v)) return false;
        for (const x of xs) {
          if (this.pickupNear(w, x)) return false;
          if (this.hazardIn(w - 2 * g.ls, w + 2 * g.ls, x, 2)) return false;
        }
        // keep lip air coins and launch arcs on this wall clear
        if (this.nodes.some((q) => q.it.air && q.it.x * side > 0 && Math.abs(this.w(q) - w) < v)) return false;
        return true;
      };
      const w = this.search((p0 + p1) / 2, ok, p0, p1);
      if (w === null) throw new Error(`${this.L.id}: no place for wall row ${k}`);
      for (const x of xs) this.add(w, { t: this.plan.wallId, x: r3(x / this.W) }, 'wall-row');
      this.wallRows.push({ w: this.w(this.nodes[this.nodes.length - 1]!), side });
      side = -side;
    }
  }

  lipLinesPlace(): void {
    const g = this.g;
    const t = this.t;
    const n = this.plan.lipLines;
    const len = g.course.length;
    for (let k = 0; k < n; k++) {
      const p0 = len * k / n;
      const p1 = len * (k + 1) / n;
      let side = 1;
      let climb = true;
      const ok = (w0: number): boolean => {
        const p = g.at(w0);
        const v = g.cruiseW(w0);
        const wl = w0 + 20 * g.ls;
        const wEnd = wl + v * LIP_COIN_T[LIP_COIN_T.length - 1]!;
        if (p.s < 2 || g.at(wEnd).ci !== p.ci || p.s + 21 > this.L.chunks[p.ci]!.length
          || wEnd > g.ws(p.ci, this.L.chunks[p.ci]!.length - 1)) return false;
        if (g.nearSpan(w0) || g.nearSpan(wEnd) || g.noLaunch(p.ci, p.s + 20)) return false;
        // the wall the main run is not using here
        const here = this.nodes.filter((q) => q.li >= 0 && PICKUPS.has(q.it.t) && this.w(q) >= w0 - 5 * g.ls && this.w(q) <= wEnd + 5 * g.ls);
        const sum = here.reduce((acc, q) => acc + q.it.x, 0);
        side = sum > 0 ? -1 : sum < 0 ? 1 : -this.sideNear(p.ci, p.s);
        if (here.some((q) => q.it.x * side > this.seam * 0.5)) return false;
        // single-line levels: the climb to the lip is the only coin line on this stretch of water
        if (this.plan.single && climb && this.nodes.some((q) => q.it.t === 'dollar' && !q.it.air && this.w(q) >= w0 - 4 * g.ls && this.w(q) <= wl + 4 * g.ls)) return false;
        // nothing else on that wall in the stretch
        if (this.nodes.some((q) => q.it.x * side > this.seam * 0.5 && this.w(q) >= w0 - 5 * g.ls && this.w(q) <= wEnd + 5 * g.ls)) return false;
        if (this.hazardIn(w0 - 3 * g.ls, wEnd + v, side * this.W * 0.7, this.W * 0.3 + 1)) return false;
        if (this.wallRows.some((r) => r.side === side && r.w > w0 - 2 * v && r.w < wEnd + 2 * v)) return false;
        if (this.rampRows.some((r) => r.w > w0 - 2 * v && r.w - 18 < wEnd + v)) return false;
        if (this.sharkW.some((w) => Math.abs(w - wl) < 1.6 * v)) return false;
        if (this.lipLines.some((l) => Math.abs(l.w - wl) < 3 * v)) return false;
        if (this.nodes.some((q) => (q.it.t === 'vent' || q.it.t === 'ramp') && Math.abs(this.w(q) - wl) < 1.6 * v)) return false;
        return true;
      };
      // single-line levels: a stretch with no other line for the climb; failing that (a level dense with coins) the
      // lip line is only its marker coin on the lip and the coins in the air
      let w0 = this.search(p0 + (p1 - p0) * 0.3, ok, p0, p1);
      if (w0 === null && this.plan.single) {
        climb = false;
        w0 = this.search(p0 + (p1 - p0) * 0.3, ok, p0, p1);
      }
      if (w0 === null) throw new Error(`${this.L.id}: no place for lip line ${k}`);
      ok(w0);
      const p = g.at(w0);
      for (let i = climb ? 0 : 5; i < 6; i++) {
        this.add(g.ws(p.ci, p.s + 4 * i), { t: 'dollar', x: r3(side * (0.34 + (1 - 0.34) * i / 5)) }, 'lip-line');
      }
      const lip = this.nodes[this.nodes.length - 1]!;
      const wl = this.w(lip);
      const v = g.cruiseW(wl);
      let top: Node | null = null;
      LIP_COIN_T.forEach((ft, j) => {
        const ticks = Math.round(ft * t.tickHz);
        const c = this.add(wl + v * ft, { t: 'dollar', x: r3(side * (this.W - lipArcX(ticks, t)) / this.W), air: true, h: this.arcH(t.lipVy, ticks) }, 'lip-coin');
        if (j === 1) top = c;
      });
      this.lipLines.push({ w: wl, side, top: top! });
    }
    this.lipLines.sort((p, q) => p.w - q.w);
  }

  /**
   * Ramp lead-in (sim-spec 10.3): three water coins in the last 0.55 s before
   * each ramp, from the coin line the rider is on (the last water coin within
   * 2.5 s) converging onto the ramp's line, so following the coins takes the
   * ramp over its row. A coin is skipped where a hazard or another pickup
   * stands, or (single-line levels) where it would start a second line.
   */
  rampLeadIn(): void {
    const g = this.g;
    for (const { ramp } of this.rampRows) {
      const rw = this.w(ramp), rx = this.xm(ramp);
      const v = g.cruiseW(rw);
      const prev = this.nodes.filter((n) => n.it.t === 'dollar' && !n.it.air && this.w(n) < rw - 3 * g.ls && this.w(n) > rw - 2.5 * v)
        .sort((p, q) => this.w(q) - this.w(p))[0];
      const pw = prev ? this.w(prev) : rw - 2.5 * v;
      const px = prev ? this.xm(prev) : rx;
      for (const ft of RAMP_LEAD_T) {
        const w = rw - ft * v;
        if (w <= pw + 2 * g.ls) continue;
        const xm = rx + (px - rx) * ((rw - w) / (rw - pw));
        if (this.hazardNear(w, xm) || this.pickupNear(w, xm)) continue;
        if (this.plan.single && this.nodes.some((q) => q.it.t === 'dollar' && !q.it.air && Math.abs(this.w(q) - w) <= 3 * g.ls && Math.abs(this.xm(q) - xm) > 4.5)) continue;
        this.add(w, { t: 'dollar', x: r3(xm / this.W) }, 'ramp-lead');
      }
    }
  }

  /**
   * No coin line leads into a hard hazard (sim-spec 10.3 "No lure"). A water
   * coin in a hazard's hit lane from `lureReach` seconds before it to 2 m past
   * it is moved sideways, more the nearer it is, so the line bends round the
   * hazard and passes it `lureClear` m from its centre: a line through a row of
   * buoys becomes a slalom. Original coins keep their t, s and order (only x
   * moves). Beta: a first player wiped where the coins led him.
   */
  unlure(): void {
    const g = this.g;
    const t = this.t;
    const hard = this.nodes.filter((n) => LURE_HAZARDS.has(n.it.t) && !n.it.air && !this.sub(n)).sort((p, q) => this.w(p) - this.w(q));
    const clearOf = (w: number, xm: number, sc: number): boolean =>
      hard.every((h) => Math.abs(this.w(h) - w) > 2 * g.ls || Math.abs(this.xm(h) - xm) >= LURE.clear / sc - 1e-6);
    // single-line levels (lint rule `lines`): a moved coin never makes a second line beside another
    const oneLine = (n: Node, w: number, xm: number): boolean => !this.plan.single || this.nodes.every((q) =>
      q === n || q.it.t !== 'dollar' || q.it.air || Math.abs(this.w(q) - w) > 3 * g.ls || Math.abs(this.xm(q) - xm) <= 4.5);
    for (const h of hard) {
      const hw = this.w(h), hx = this.xm(h);
      const sc = g.segs[h.ci]!.scale;
      const need = LURE.clear / sc;
      const reach = LURE.reach * g.cruiseW(hw);
      const coins = this.nodes.filter((n) => n.it.t === 'dollar' && !n.it.air && !g.inSpan(n.ci, n.it.s)
        && this.w(n) > hw - reach && this.w(n) <= hw + 2 * g.ls && Math.abs(this.xm(n) - hx) < need
        // a coin leading onto a ramp before the hazard is the way over it
        && !this.nodes.some((r) => r.it.t === 'ramp' && this.w(r) >= this.w(n) - 0.5 && this.w(r) <= hw && Math.abs(this.xm(r) - this.xm(n)) <= t.rampHalfWidth));
      if (!coins.length) continue;
      // bend toward the channel's middle, or (a hazard in the middle) the side the coins already lean to
      const lean = coins.reduce((a, n) => a + this.xm(n) - hx, 0);
      const first = Math.abs(hx) > 1 ? -Math.sign(hx) : lean !== 0 ? Math.sign(lean) : 1;
      for (const n of coins) {
        const w = this.w(n);
        const k = w >= hw ? 1 : 1 - (hw - w) / reach; // share of the full step: 0 at reach, 1 at the hazard
        const want = need * (0.6 + 0.4 * k);
        let moved = false;
        // the nearest clear spot: the wanted step, then wider (another hazard may stand beside this one)
        for (const step of [1, 1.5, 2, 2.5, 3, 4]) {
          for (const dir of [first, -first]) {
            const have = Math.sign(this.xm(n) - hx) === dir ? Math.abs(this.xm(n) - hx) : 0;
            const xm = hx + dir * Math.max(want * step, have);
            if (Math.abs(xm) > this.W - 0.3 || !clearOf(w, xm, sc) || !oneLine(n, w, xm)) continue;
            n.it.x = r3(xm / this.W);
            moved = true;
            break;
          }
          if (moved) break;
        }
        if (moved || w < hw - 0.25 * g.cruiseW(hw)) continue;
        // an added coin with nowhere safe to go is dropped; an original one must find a place
        if (n.li < 0) { this.nodes.splice(this.nodes.indexOf(n), 1); continue; }
        throw new Error(`${this.L.id}: no way to bend the coin at ${this.L.chunks[n.ci]!.id}:${n.it.s} round the ${h.it.t}`);
      }
    }
  }

  /** Added coins on the water that ended up beside a hazard are dropped (stricter than the lint, never a lure). */
  cleanup(): void {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i]!;
      if (n.li >= 0 || n.it.t !== 'dollar' || n.it.air || this.g.inSpan(n.ci, n.it.s)) continue;
      if (this.hazardNear(this.w(n), this.xm(n))) this.nodes.splice(i, 1);
    }
  }

  gems(): void {
    const g = this.g;
    const t = this.t;
    let have = this.nodes.filter((n) => n.it.t === 'pearl').length;
    for (let i = 1; i < this.lipLines.length && have < 6; i += 2) {
      this.lipLines[i]!.top.it.t = 'pearl';
      this.lipLines[i]!.top.role = 'gem-lip';
      have++;
    }
    if (have < 6) {
      const ci = this.L.chunks.findIndex((c) => c.closeOut && c.closeOut.length === 2);
      if (ci >= 0) {
        const [c0, c1] = this.L.chunks[ci]!.closeOut as [number, number];
        this.add(g.ws(ci, (c0 + c1) / 2), { t: 'pearl', x: 1 }, 'gem-tube');
        have++;
      }
    }
    for (const r of this.rampRows) {
      if (have >= 6) break;
      const ramp = r.ramp;
      const v = g.cruiseW(this.w(ramp));
      const ticks = Math.round(RAMP_PEARL_T * t.tickHz);
      this.add(this.w(ramp) + v * RAMP_PEARL_T, { t: 'pearl', x: ramp.it.x, air: true, h: this.arcH(t.rampVy * t.perfectMul, ticks) }, 'gem-ramp');
      have++;
    }
    if (have !== 6) throw new Error(`${this.L.id}: ${have} pearls`);
  }

  /** No water coin of another line beside (w, xm): within 3 authored metres along (4 to be safe) and more than 3 m to the side. */
  lineClear(ws: number, xm: number): boolean {
    const g = this.g;
    return !this.nodes.some((q) => q.it.t === 'dollar' && !q.it.air && !g.inSpan(q.ci, q.it.s)
      && Math.abs(this.w(q) - ws) <= 4 * g.ls && Math.abs(this.xm(q) - xm) > 3);
  }

  /**
   * Single-line levels: the coin budget makes the one line longer. Each run of
   * water coins is continued past its last coin on the same line, 4 authored
   * metres apart, up to 5 coins, while the water is clear (no hazard, tube,
   * ramp row or other line there) and the level is under its coin target.
   */
  lineExtend(): void {
    const g = this.g;
    const target = this.plan.coins;
    let n = this.nodes.filter((q) => q.it.t === 'dollar').length;
    this.L.chunks.forEach((c, ci) => {
      const coins = this.nodes.filter((q) => q.ci === ci && q.it.t === 'dollar' && !q.it.air && !g.inSpan(ci, q.it.s))
        .sort((p, q) => p.it.s - q.it.s);
      coins.forEach((last, i) => {
        const next = coins[i + 1];
        if (next && next.it.s - last.it.s <= 12) return;   // not the end of a run
        const prev = coins[i - 1];
        if (!prev || last.it.s - prev.it.s > 12) return;   // a lone coin is not a line
        // a line that is climbing or dropping levels out: the continuation stays at the last coin's x
        const x = last.it.x;
        if (Math.abs(x) >= 0.97) return;                   // a line into the lip ends in the air
        for (let k = 1; k <= 5 && n < target; k++) {
          const s = last.it.s + 4 * k;
          if (s >= c.length - 2 || (next && next.it.s - s < 8)) break;
          const ws = g.ws(ci, s);
          const xm = x * this.W;
          if (g.k(ci, s) > 0 || g.nearSpan(ws)) break;
          if (this.hazardNear(ws, xm) || this.hazardIn(ws - 3 * g.ls, ws + 3 * g.ls, xm, 1.5)) break;
          if (this.rampRows.some((r) => ws > r.w - 18 - 3 * g.ls && ws < r.w + Math.max(3 * g.ls, 0.8 * g.cruiseW(r.w)))) break;
          if (this.nodes.some((q) => PICKUPS.has(q.it.t) && Math.abs(this.w(q) - ws) < 2 * g.ls && Math.abs(this.xm(q) - xm) < 1.5)) break;
          if (!this.lineClear(ws, xm)) break;
          this.add(ws, { t: 'dollar', x }, 'line-extend');
          n++;
        }
      });
    });
  }

  floorTrail(): void {
    const g = this.g;
    const target = this.plan.coins;
    const count = (): number => this.nodes.filter((n) => n.it.t === 'dollar').length;
    let n = count();
    this.L.chunks.forEach((c, ci) => {
      let prev: number | null = null;
      for (let s = 8; s < c.length && n < target; s += 8) {
        const ws = g.ws(ci, s);
        if (g.k(ci, s) > 0 || g.nearSpan(ws)) { prev = null; continue; }
        const run = this.nodes.filter((q) => q.ci === ci && q.li >= 0 && PICKUPS.has(q.it.t) && !q.it.air && Math.abs(q.it.s - s) <= 6);
        // the main run is on a wall here: the nearest original coin is above the wall foot
        const nearest = run.sort((p, q) => Math.abs(p.it.s - s) - Math.abs(q.it.s - s) || p.li - q.li)[0];
        if (!nearest || Math.abs(this.xm(nearest)) <= this.a) { prev = null; continue; }
        const sd = Math.sign(nearest.it.x) || 1;
        const order: number[] = prev !== null ? [prev, 0, -sd, sd, -2 * sd, 2 * sd] : [0, -sd, sd, -2 * sd, 2 * sd];
        const j: number | undefined = order.find((j: number) => {
          const xm = this.slot(j) * this.W;
          if (this.hazardNear(ws, xm) || this.hazardIn(ws - 3 * g.ls, ws + 3 * g.ls, xm, 1.5)) return false;
          // not just behind a ramp row either: the ramp's air carries the rider past it and a wall rider cannot get
          // back to the floor in time (a bot proved a coin 0.27 s behind a row unreachable)
          if (this.rampRows.some((r) => ws > r.w - 18 - 3 * g.ls && ws < r.w + Math.max(3 * g.ls, 0.8 * g.cruiseW(r.w)))) return false;
          if (this.nodes.some((q) => PICKUPS.has(q.it.t) && Math.abs(this.w(q) - ws) < 2 * g.ls && Math.abs(this.xm(q) - xm) < 1.5)) return false;
          return true;
        });
        if (j === undefined) { prev = null; continue; }
        this.add(ws, { t: 'dollar', x: this.slot(j) }, 'floor-trail');
        prev = j;
        n++;
      }
    });
  }

  applyOverrides(): void {
    this.L.chunks.forEach((c, ci) => {
      const o = this.ov[c.id];
      if (!o) return;
      for (const [k, x] of Object.entries(o.x ?? {})) {
        const n = this.nodes.find((q) => q.ci === ci && q.li === Number(k));
        if (!n) throw new Error(`overrides ${c.id}: no legacy item ${k}`);
        n.it.x = x;
      }
      for (const it of o.add ?? []) this.nodes.push({ ci, it: { ...it, add: true }, li: -1, role: 'override', th: -1, side: 0 });
    });
  }
  applyRemoves(): void {
    this.L.chunks.forEach((c, ci) => {
      const rm = this.ov[c.id]?.remove;
      if (!rm || !rm.length) return;
      const added = this.out(ci).filter((it) => it.add);
      const drop = new Set(rm.map((i) => {
        const it = added[i];
        if (!it) throw new Error(`overrides ${c.id}: remove ${i} names no added item`);
        return it;
      }));
      for (let i = this.nodes.length - 1; i >= 0; i--) if (drop.has(this.nodes[i]!.it)) this.nodes.splice(i, 1);
    });
  }

  /** chunk items, legacy order kept, sorted by s (stable) */
  out(ci: number): Item[] {
    const mine = this.nodes.filter((n) => n.ci === ci);
    const legacy = mine.filter((n) => n.li >= 0).sort((p, q) => p.li - q.li);
    const added = mine.filter((n) => n.li < 0);
    return [...legacy, ...added].map((n, i) => ({ n, i })).sort((p, q) => p.n.it.s - q.n.it.s || p.i - q.i).map((p) => p.n.it);
  }

  build(): LevelData {
    this.L.chunks.forEach((c, ci) => this.mapChunk(c, ci));
    this.placeH1();
    this.applyOverrides();
    this.trailFill();
    this.tubes();
    this.sharks();
    this.jelly();
    this.ramps();
    this.wallRowsPlace();
    this.lipLinesPlace();
    this.cleanup();
    this.gems();
    if (this.plan.single) this.lineExtend();
    else this.floorTrail();
    this.rampLeadIn();
    this.unlure();
    this.applyRemoves();
    // pearl numbers: legacy in s order, then added in the order they were made
    const pearls = this.nodes.filter((n) => n.it.t === 'pearl');
    const legacyP = pearls.filter((n) => n.li >= 0).sort((p, q) => this.w(p) - this.w(q) || p.ci - q.ci || p.li - q.li);
    const addedP = pearls.filter((n) => n.li < 0);
    [...legacyP, ...addedP].forEach((n, i) => { n.it.gem = i; });
    const chunks: Chunk[] = this.L.chunks.map((c, ci) => {
      const ch: Chunk = { id: c.id, length: c.length, items: [] };
      if (c.waveSpeed !== undefined) ch.waveSpeed = c.waveSpeed;
      if (c.radius !== undefined) ch.radius = c.radius;
      if (c.closeOut !== undefined) ch.closeOut = c.closeOut;
      if (TUBE_LOOPS[c.id]) ch.tubeLoops = TUBE_LOOPS[c.id];
      if (c.weight !== undefined) ch.weight = c.weight;
      ch.items = this.out(ci);
      return ch;
    });
    const d: LevelData = { format: 2, id: this.L.id, name: this.L.name, sky: this.L.sky, water: this.L.water, chunks };
    if (this.L.dark !== undefined) d.dark = this.L.dark;
    return d;
  }
}

// ---------------------------------------------------------------- output

const KEYS: Array<keyof Item> = ['t', 's', 'x', 'air', 'h', 'text', 'push', 'len', 'leap', 'gem', 'add'];

function itemJson(it: Item): string {
  const o: Record<string, unknown> = {};
  for (const k of KEYS) if (it[k] !== undefined) o[k] = it[k];
  return JSON.stringify(o);
}

/** The file text of a format-2 level: one chunk header and one item per line, like the originals. */
export function levelText(d: LevelData): string {
  const head: Record<string, unknown> = { format: 2, id: d.id, name: d.name, sky: d.sky, water: d.water };
  if (d.dark !== undefined) head.dark = d.dark;
  const h = JSON.stringify(head);
  const chunks = d.chunks.map((c) => {
    const ch: Record<string, unknown> = { id: c.id, length: c.length };
    for (const k of ['waveSpeed', 'radius', 'closeOut', 'tubeLoops', 'weight'] as const) if (c[k] !== undefined) ch[k] = c[k];
    const ct = JSON.stringify(ch);
    return `    ${ct.slice(0, -1)},"items":[\n${c.items.map((it) => '      ' + itemJson(it)).join(',\n')}\n    ]}`;
  });
  return `${h.slice(0, -1)},"chunks":[\n${chunks.join(',\n')}\n]}\n`;
}

export function exceptionsText(e: readonly ExceptionEntry[]): string {
  if (!e.length) return '[]\n';
  return `[\n${e.map((x) => '  ' + JSON.stringify(x)).join(',\n')}\n]\n`;
}

export interface MigrateResult { levels: LevelData[]; exceptions: ExceptionEntry[] }

/**
 * Converts the six levels. Exceptions are the H1 placements that failed and
 * the static-lint failures made only of legacy items (the originals put them
 * there; their s cannot move). A failure that involves an added item is not
 * an exception: it throws, so the generator never hides its own mistakes.
 */
export function migrateLevels(legacy: readonly LegacyLevel[], overrides: Overrides, t: Tuning = DEFAULT_TUNING): MigrateResult {
  const levels: LevelData[] = [];
  const exceptions: ExceptionEntry[] = [];
  for (const L of legacy) {
    const index = LEVEL_IDS.indexOf(L.id);
    if (index < 0) throw new Error(`unknown level ${L.id}`);
    const b = new LevelBuild(L, index, overrides, t);
    const d = b.build();
    levels.push(d);
    exceptions.push(...b.exceptions);
    for (const f of lintLevel(d, L, PLAN[L.id]!, t, b.exceptions)) {
      if (!f.legacyOnly || f.li < 0) continue;
      if (exceptions.some((e) => e.level === L.id && e.chunk === f.chunk && e.index === f.li && e.rule === f.rule)) continue;
      exceptions.push({ level: L.id, chunk: f.chunk, index: f.li, t: f.t, s: f.s, rule: f.rule, reason: `original placement: ${f.msg}` });
    }
  }
  return { levels, exceptions };
}

// ---------------------------------------------------------------- files

export function readInputs(root: string): { legacy: LegacyLevel[]; overrides: Overrides } {
  const legacy = LEVEL_IDS.map((id) => JSON.parse(fs.readFileSync(path.join(root, 'levels', 'legacy', `${id}.json`), 'utf8')) as LegacyLevel);
  const overrides = JSON.parse(fs.readFileSync(path.join(root, 'levels', 'overrides.json'), 'utf8')) as Overrides;
  return { legacy, overrides };
}

/** The files the tool writes, path relative to the repository root -> text. */
export function outputs(root: string, t: Tuning = DEFAULT_TUNING): Map<string, string> {
  const { legacy, overrides } = readInputs(root);
  const r = migrateLevels(legacy, overrides, t);
  const files = new Map<string, string>();
  for (const d of r.levels) files.set(`levels/${d.id}.json`, levelText(d));
  files.set('levels/exceptions.json', exceptionsText(r.exceptions));
  return files;
}

export function writeLevels(root: string): string[] {
  const files = outputs(root);
  for (const [p, text] of files) fs.writeFileSync(path.join(root, p), text);
  return [...files.keys()];
}

export type { LegacyItem };
