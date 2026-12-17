// Graphics quality and the frame-time governor (docs/ART_DIRECTION.md,
// "Quality"). View only: nothing here touches the sim.
//
// Tiers: High (pixel ratio 3), Medium (2), Low (1.5). Auto starts at
// min(devicePixelRatio, 2) (a phone at 3 drew 9 pixels per CSS pixel and
// spent its first 20 s stepping down); when the 45-frame average frame time
// stays over 19 ms for 1.5 s it drops the ratio by 0.25 (0.5 when over 28 ms)
// down to 1.25 and then a tier. It climbs back after 6 s under 12 ms, but
// never above a ratio or tier it had to leave: every change resizes the
// canvas (a visible hitch), and climbing back into a level that was too slow
// made it saw up and down every few seconds on a phone. It never changes
// inside a tube (the caller passes `frozen`). `update` allocates nothing.

export type QualitySetting = 'auto' | 'high' | 'medium' | 'low';
export type Tier = 'high' | 'medium' | 'low';

/** View-only constants of the governor. */
export const QUALITY_TUNING = {
  ratio: { high: 3, medium: 2, low: 1.5 } as Record<Tier, number>,
  /** the highest ratio Auto starts at */
  autoStart: 2,
  window: 45,
  slowMs: 19,
  /** average frame time over which a step is twice as big */
  verySlowMs: 28,
  slowFor: 1.5,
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
  /** the best ratio and tier Auto may climb back to: lowered past every drop */
  private capRatio = 3;
  private capTier = 0;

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
      this.ratio = Math.min(this.device, Q.autoStart);
      this.capRatio = this.ratio;
      this.capTier = 0;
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
      return this.down(avg > Q.verySlowMs ? 2 : 1);
    }
    if (this.fastT >= Q.fastFor) {
      this.fastT = 0;
      return this.up();
    }
    return false;
  }

  private down(steps: number): boolean {
    const Q = QUALITY_TUNING;
    if (this.ratio - Q.ratioStep >= Q.ratioMin - 1e-6) {
      this.ratio = Math.max(Q.ratioMin, this.ratio - Q.ratioStep * steps);
    } else {
      const t = TIERS.indexOf(this.tier);
      if (t >= TIERS.length - 1) return false;
      this.tier = TIERS[t + 1]!;
    }
    // what was too slow is not tried again
    this.capRatio = Math.min(this.capRatio, this.ratio);
    this.capTier = Math.max(this.capTier, TIERS.indexOf(this.tier));
    this.changes++;
    this.restart();
    return true;
  }

  private up(): boolean {
    const Q = QUALITY_TUNING;
    const t = TIERS.indexOf(this.tier);
    if (t > this.capTier) {
      this.tier = TIERS[t - 1]!;
    } else {
      if (t > 0) return false;
      const cap = Math.min(this.device, Q.autoStart, this.capRatio);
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
