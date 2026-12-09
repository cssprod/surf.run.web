// Where things are. The only place positions are computed for the new view:
// the water mesh, the surfer, items, the camera and the spray all come
// through here, and every cross-section point comes from the sim's
// `crossSection(x, scale, k)` (sim/src/section.ts), so arc length, and with
// it every hit width, is the sim's own.
//
// World frame (three.js): +Y up, the channel runs toward -Z. A floating
// origin keeps numbers small: `setOrigin(s)` puts the course point at `s` at
// world (0, 0, 0); call it once per frame with the rider's s.
//
// Meander (view only, ART_DIRECTION "The channel"): the channel's heading is
// `f(s) * theta0(s)` where theta0 is the heading of `amp * sin(2 PI s / period)`
// and `f` fades to 0 from `straightLead` metres before a tube, a ramp or a
// leaping shark and stays 0 through them. The path is integrated once per
// course into tables (no per-frame work beyond a lookup). The sim's channel
// is straight; this only bends the drawing, gently enough that an item is
// drawn where it will pass (see SCENE_PATH.maxCurv).
import { crossSection, viewScale, type SectionPoint } from '@sim/section';
import { halfWidth, tubeK } from '@sim/lateral';
import type { Course, Seg, Tuning } from '@sim/types';

export const SCENE_PATH = {
  /** metres of sideways swing of the meander */
  amp: 20,
  /** metres per meander wave */
  period: 1800,
  /** the meander is straight from this far before a tube, ramp or leaping shark */
  straightLead: 150,
  /** metres over which the meander fades in and out */
  fade: 500,
  /** and this far after a ramp or shark */
  straightTail: 30,
  /** table step in metres */
  step: 2,
  /** documented cap (per metre); the fade keeps the curve near it, see the report */
  maxCurv: 0.00025,
};

/** A point on the channel in world space, with its frame. */
export interface Placed {
  x: number; y: number; z: number;
  /** surface normal (world) */
  nx: number; ny: number; nz: number;
  /** surface tilt in the cross-section (radians, sim convention) */
  tilt: number;
  /** channel heading at s (radians about +Y; 0 = straight down -Z) */
  yaw: number;
  /** tube blend and drawn scale used */
  k: number; scale: number;
}
export const newPlaced = (): Placed => ({ x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, tilt: 0, yaw: 0, k: 0, scale: 1 });

const smooth = (e0: number, e1: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export class ChannelPath {
  course: Course | null = null;
  t: Tuning;
  /** half-width W of the rideable strip (reference metres) */
  W: number;
  private s0 = 0;
  private hx = new Float64Array(2);
  private hz = new Float64Array(2);
  private hy = new Float64Array(2);
  /** floating origin (table values at the rider) */
  private ox = 0;
  private oz = 0;
  private sec: SectionPoint = { px: 0, py: 0, nx: 0, ny: 1, tilt: 0 };
  private segHint = 0;

  constructor(t: Tuning) {
    this.t = t;
    this.W = halfWidth(t);
  }

  /** Build the meander tables for a course. Allocates (once per course). */
  setCourse(c: Course, t: Tuning): void {
    this.course = c;
    this.t = t;
    this.W = halfWidth(t);
    const P = SCENE_PATH;
    // straight zones [from, to]
    const zones: number[] = [];
    for (const sg of c.segs) {
      if (sg.close0 >= 0) zones.push(sg.close0 - t.tubeLead - P.straightLead, sg.close1 + t.tubeLead);
    }
    for (const it of c.items) {
      if (it.t === 'ramp' || (it.t === 'jetski' && it.leap)) zones.push(it.s - P.straightLead, it.s + P.straightTail);
    }
    this.s0 = -400;
    const s1 = c.length + 800;
    const n = Math.ceil((s1 - this.s0) / P.step) + 2;
    this.hx = new Float64Array(n);
    this.hz = new Float64Array(n);
    this.hy = new Float64Array(n);
    const w = (2 * Math.PI) / P.period;
    let x = 0, z = 0;
    for (let i = 0; i < n; i++) {
      const s = this.s0 + i * P.step;
      // distance to the nearest straight zone
      let d = Infinity;
      for (let j = 0; j < zones.length; j += 2) {
        const a = zones[j]!, b = zones[j + 1]!;
        const dd = s < a ? a - s : s > b ? s - b : 0;
        if (dd < d) d = dd;
      }
      const f = smooth(0, P.fade, d);
      const yaw = f * Math.atan(P.amp * w * Math.cos(w * s));
      this.hx[i] = x; this.hz[i] = z; this.hy[i] = yaw;
      // integrate the unit tangent (sin yaw, -cos yaw) in x, z
      x += Math.sin(yaw) * P.step;
      z -= Math.cos(yaw) * P.step;
    }
    this.segHint = 0;
  }

  /** Put the course point at `s` at the world origin. */
  setOrigin(s: number): void {
    this.lookup(s);
    this.ox = this.lx; this.oz = this.lz;
  }

  private lx = 0;
  private lz = 0;
  private lyaw = 0;
  private lookup(s: number): void {
    if (!this.course) { this.lx = 0; this.lz = -s; this.lyaw = 0; return; }
    const f = (s - this.s0) / SCENE_PATH.step;
    const n = this.hx.length;
    let i = Math.floor(f);
    if (i < 0) i = 0; else if (i > n - 2) i = n - 2;
    const u = f - i;
    this.lx = this.hx[i]! + (this.hx[i + 1]! - this.hx[i]!) * u;
    this.lz = this.hz[i]! + (this.hz[i + 1]! - this.hz[i]!) * u;
    this.lyaw = this.hy[i]! + (this.hy[i + 1]! - this.hy[i]!) * u;
    // beyond the table: straight
    if (f < 0) this.lz -= f * SCENE_PATH.step;
    if (f > n - 1) this.lz -= (f - (n - 1)) * SCENE_PATH.step;
  }

  /** Channel centre at s in world space, its heading, written to `out` (x, z, yaw; y = 0). */
  centre(s: number, out: Placed): Placed {
    this.lookup(s);
    out.x = this.lx - this.ox; out.y = 0; out.z = this.lz - this.oz; out.yaw = this.lyaw;
    return out;
  }

  /** Segment at s (cached hint: s moves slowly). */
  seg(s: number): Seg | null {
    const c = this.course;
    if (!c || c.segs.length === 0) return null;
    let i = Math.min(this.segHint, c.segs.length - 1);
    while (i > 0 && s < c.segs[i]!.s0) i--;
    while (i < c.segs.length - 1 && s >= c.segs[i]!.s1) i++;
    this.segHint = i;
    return c.segs[i]!;
  }

  /** Tube blend k at s (the sim's tubeK). */
  kAt(s: number): number {
    const sg = this.seg(s);
    return sg ? tubeK(s, sg, this.t) : 0;
  }

  /** Drawn scale at s (the sim's viewScale). */
  scaleAt(s: number): number {
    return this.course ? viewScale(s, this.course, this.t) : 1;
  }

  /**
   * World position of a point at course position `s`, across `x` (reference
   * metres), `h` metres off the water. On the water the offset follows the
   * normal; in the open the air offset leans toward straight up so a lip
   * launch reads as going up (in a tube it is the normal, toward the centre).
   * `k` and `scale` < 0 mean "look them up at s".
   */
  place(s: number, x: number, h: number, out: Placed, k = -1, scale = -1): Placed {
    const kk = k < 0 ? this.kAt(s) : k;
    const sc = scale < 0 ? this.scaleAt(s) : scale;
    const sec = this.sec;
    crossSection(x, sc, kk, this.t, sec);
    let dx = sec.nx, dy = sec.ny;
    if (h !== 0) {
      const up = (1 - kk) * SCENE_PATH_AIR_UP;
      dx = sec.nx; dy = sec.ny + up;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
    }
    const lx = sec.px + dx * h;
    const ly = sec.py + dy * h;
    this.centre(s, out);
    const c = Math.cos(out.yaw), sn = Math.sin(out.yaw);
    // the channel's right vector is (cos yaw, 0, sin yaw); forward (sin yaw, 0, -cos yaw)
    out.x += c * lx;
    out.z += sn * lx;
    out.y = ly;
    out.nx = c * sec.nx; out.nz = sn * sec.nx; out.ny = sec.ny;
    out.tilt = sec.tilt;
    out.k = kk; out.scale = sc;
    return out;
  }

  /** The raw cross-section (in the section plane) at x, for the mesh builder. */
  section(x: number, scale: number, k: number, out: SectionPoint): SectionPoint {
    crossSection(x, scale, k, this.t, out);
    return out;
  }
}

/** How much an air offset leans toward straight up in the open (0 = along the normal). */
export const SCENE_PATH_AIR_UP = 0.8;
