// Graphics quality and the frame-time governor (docs/ART_DIRECTION.md,
// "Quality"). View only: nothing here touches the sim.
//
// Tiers: High (pixel ratio 3), Medium (2), Low (1.5). Auto starts at
// min(devicePixelRatio, 3); when the 45-frame average frame time stays over
// 19 ms for 2 s it drops the ratio by 0.25 down to 1.25 and then a tier; it
// climbs back after 6 s under 12 ms. It never changes inside a tube (the
// caller passes `frozen`). `update` allocates nothing.

export type QualitySetting = 'auto' | 'high' | 'medium' | 'low';
export type Tier = 'high' | 'medium' | 'low';

/** View-only constants of the governor. */
export const QUALITY_TUNING = {
  ratio: { high: 3, medium: 2, low: 1.5 } as Record<Tier, number>,
  window: 45,
  slowMs: 19,
  slowFor: 2,
  fastMs: 12,
  fastFor: 6,
  ratioStep: 0.25,
  ratioMin: 1.25,
  /** frames longer than this (tab switch, GC hiccup) are ignored */
  ignoreMs: 250,
};

const TIERS: Tier[] = ['high', 'medium', 'low'];

export class Quality {
  setting: QualitySetting = 'auto';
  tier: Tier = 'high';
  /** the pixel ratio the renderer should use now */
  ratio = 1;
  /** number of steps taken (for the lab and stats) */
  changes = 0;
  private ring = new Float32Array(QUALITY_TUNING.window);
  private n = 0;
  private sum = 0;
  private slowT = 0;
  private fastT = 0;
  private device = 1;

  constructor(devicePixelRatio: number) {
    this.device = devicePixelRatio;
    this.set('auto');
  }

  /** Average frame time in ms over the window (0 until it has data). */
  get avgMs(): number { return this.n ? this.sum / Math.min(this.n, this.ring.length) : 0; }

  set(s: QualitySetting): void {
    this.setting = s;
    const Q = QUALITY_TUNING;
    if (s === 'auto') {
      this.tier = 'high';
      this.ratio = Math.min(this.device, Q.ratio.high);
    } else {
      this.tier = s;
      this.ratio = Math.min(Math.max(this.device, 1), Q.ratio[s]);
    }
    this.slowT = this.fastT = 0;
  }

  /** Feed one frame. Returns true when `ratio` or `tier` changed. */
  update(frameDt: number, frozen: boolean): boolean {
    const Q = QUALITY_TUNING;
    const ms = frameDt * 1000;
    if (ms <= 0 || ms > Q.ignoreMs) return false;
    const i = this.n % this.ring.length;
    if (this.n >= this.ring.length) this.sum -= this.ring[i]!;
    this.ring[i] = ms;
    this.sum += ms;
    this.n++;
    if (this.setting !== 'auto' || this.n < this.ring.length) return false;
    const avg = this.avgMs;
    this.slowT = avg > Q.slowMs ? this.slowT + frameDt : 0;
    this.fastT = avg < Q.fastMs ? this.fastT + frameDt : 0;
    if (frozen) return false;
    if (this.slowT >= Q.slowFor) {
      this.slowT = 0;
      return this.down();
    }
    if (this.fastT >= Q.fastFor) {
      this.fastT = 0;
      return this.up();
    }
    return false;
  }

  private down(): boolean {
    const Q = QUALITY_TUNING;
    if (this.ratio - Q.ratioStep >= Q.ratioMin - 1e-6) {
      this.ratio -= Q.ratioStep;
    } else {
      const t = TIERS.indexOf(this.tier);
      if (t >= TIERS.length - 1) return false;
      this.tier = TIERS[t + 1]!;
    }
    this.changes++;
    this.restart();
    return true;
  }

  private up(): boolean {
    const Q = QUALITY_TUNING;
    const t = TIERS.indexOf(this.tier);
    if (t > 0) {
      this.tier = TIERS[t - 1]!;
    } else {
      const cap = Math.min(this.device, Q.ratio.high);
      if (this.ratio + Q.ratioStep > cap + 1e-6) return false;
      this.ratio += Q.ratioStep;
    }
    this.changes++;
    this.restart();
    return true;
  }

  /** a change invalidates the measured window */
  private restart(): void {
    this.n = 0;
    this.sum = 0;
    this.slowT = this.fastT = 0;
  }
}
