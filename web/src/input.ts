// Keyboard and touch input, sampled once per sim tick.
// Keyboard: W/S or arrows carve, Space stall; in the air A/D spin, S backflip,
// J/K/L grabs.
// Touch: drag up/down to carve, hold still to stall; in the air drag sideways
// to spin, drag down to backflip, and a second finger grabs (left, middle or
// right third of the screen picks the grab).
import type { Input, Mode } from '@sim';

const DEAD = 10;
const HOLD_MS = 220;

interface Touch {
  x0: number; y0: number; x: number; y: number; t0: number;
}

export class InputSource {
  private keys = new Set<string>();
  private touches = new Map<number, Touch>();
  private lastMode: Mode = 'ride';
  /** pixels of drag for full carve = 70 / sensitivity */
  sensitivity = 1;
  usedTouch = false;
  onKey: (code: string) => void = () => {};

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.touches.clear(); });
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.usedTouch = true;
      target.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now() });
    });
    target.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId);
      if (t) { t.x = e.clientX; t.y = e.clientY; }
    });
    const up = (e: PointerEvent): void => { this.touches.delete(e.pointerId); };
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  sample(mode: Mode): Input {
    let carve = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0);
    let stall = this.down('Space');
    let spin = (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0);
    let grab = this.down('KeyJ') ? 1 : this.down('KeyK') ? 2 : this.down('KeyL') ? 3 : 0;

    // A jump starts each touch afresh, so the drag that carved up the lip is not
    // read as a flip and sideways drags spin from the first pixel.
    if (mode === 'air' && this.lastMode !== 'air') {
      for (const t of this.touches.values()) { t.x0 = t.x; t.y0 = t.y; t.t0 = performance.now(); }
    }
    this.lastMode = mode;
    const all = [...this.touches.values()];
    const first = all[0];
    if (first) {
      const dx = first.x - first.x0;
      const dy = first.y0 - first.y;
      const full = 70 / this.sensitivity;
      if (Math.abs(dy) > DEAD) carve = Math.max(-1, Math.min(1, (dy - Math.sign(dy) * DEAD) / full));
      if (mode === 'air') {
        // One axis at a time in the air, so a diagonal swipe spins or flips, not both.
        if (Math.abs(dx) > Math.abs(dy)) {
          carve = 0;
          if (Math.abs(dx) > DEAD * 2) spin = Math.sign(dx);
        } else spin = 0;
        // Grab: a second finger, or the first finger held still (screen third picks the grab).
        const grabber = all[1] ?? (Math.abs(dx) <= DEAD && Math.abs(dy) <= DEAD ? first : undefined);
        if (grabber) grab = 1 + Math.min(2, Math.floor((grabber.x / window.innerWidth) * 3));
      } else if (Math.abs(dy) <= DEAD && Math.abs(dx) <= DEAD && performance.now() - first.t0 > HOLD_MS) {
        stall = true;
      }
    }
    return { carve, stall, spin, grab };
  }
}
