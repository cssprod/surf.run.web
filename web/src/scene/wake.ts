// The V wake (ART_DIRECTION "Wake, spray and water"): the rider's last
// 0.8 s of path as 12 samples (s, x, on, widen) written in place into the
// water shader's uniform array. Sample 0 is always the rider now. The water
// shader draws two beaded foam arms and a churned core along it, behind the
// board only; `on` is 0 for samples taken in the air, so the wake stops
// there. Allocates nothing per frame.
import * as THREE from 'three';

export const WAKE_N = 12;

/** View-only constants of the wake. */
export const WAKE_TUNING = {
  /** seconds of path kept */
  span: 0.8,
  /** metres behind the board over which it fades */
  length: 18,
  /** how much the outside of a turn opens, per m/s of sideways speed */
  widenPerVx: 0.05,
  widenMax: 0.9,
};

/** Equipped wake cosmetic ids (docs/economy.md) to colours. 'rainbow' is special. */
export const WAKE_COLORS: Record<string, number> = {
  'wake.white': 0xffffff, 'wake.aqua': 0x8ff7ff, 'wake.pink': 0xffa6dc, 'wake.gold': 0xffe27a,
  'wake.lime': 0xc8ff8a, 'wake.violet': 0xc9a8ff, 'wake.glitter': 0xfff6fb, 'wake.ember': 0xffb27a,
};

export class Wake {
  private s = new Float64Array(WAKE_N);
  private x = new Float32Array(WAKE_N);
  private on = new Float32Array(WAKE_N);
  private wide = new Float32Array(WAKE_N);
  /** ring head: index of the newest stored sample */
  private head = 0;
  private acc = 0;
  private filled = false;
  color = new THREE.Color(0xffffff);
  rainbow = false;

  reset(): void { this.filled = false; this.acc = 0; }

  setStyle(id: string | number | undefined): void {
    const key = typeof id === 'string' && !id.startsWith('wake.') ? `wake.${id}` : id;
    this.rainbow = key === 'wake.rainbow';
    if (typeof key === 'number') this.color.setHex(key);
    else this.color.setHex(WAKE_COLORS[key ?? ''] ?? 0xffffff);
  }

  /** Record the rider; `riding` false in the air or wiped out. */
  update(dt: number, s: number, x: number, vx: number, riding: boolean, W: number): void {
    const step = WAKE_TUNING.span / (WAKE_N - 1);
    const widen = Math.max(-WAKE_TUNING.widenMax, Math.min(WAKE_TUNING.widenMax, vx * WAKE_TUNING.widenPerVx));
    if (!this.filled) {
      for (let i = 0; i < WAKE_N; i++) { this.s[i] = s - i * 0.01; this.x[i] = x; this.on[i] = riding ? 1 : 0; this.wide[i] = 0; }
      this.filled = true;
    }
    this.acc += dt;
    if (this.acc >= step) {
      this.acc %= step;
      this.head = (this.head + 1) % WAKE_N;
    }
    // the newest stored slot always tracks the rider; older ones are frozen
    const h = this.head;
    this.s[h] = s; this.x[h] = x; this.on[h] = riding ? 1 : 0; this.wide[h] = widen;
    void W;
  }

  /** Write newest-first into the shader's vec4 array (s, x, on, widen). */
  write(u: THREE.Vector4[], s: number, x: number, riding: boolean, vx: number): void {
    u[0]!.set(s, x, riding ? 1 : 0, Math.max(-WAKE_TUNING.widenMax, Math.min(WAKE_TUNING.widenMax, vx * WAKE_TUNING.widenPerVx)));
    for (let i = 1; i < WAKE_N; i++) {
      const j = (this.head - i + 1 + WAKE_N * 2) % WAKE_N;
      // slot head is the rider (already in u[0]); older samples follow
      const jj = (j - 1 + WAKE_N) % WAKE_N;
      u[i]!.set(this.s[jj]!, this.x[jj]!, this.on[jj]!, this.wide[jj]!);
    }
  }
}
