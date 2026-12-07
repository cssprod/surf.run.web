// Keyboard and touch input, sampled once per sim tick.
// Keyboard: W/S or arrows carve, Space stall, A/D spin (air), J/K grab (air).
// Touch: drag up/down to carve, hold still to stall; in the air drag
// left/right to spin and add a second finger to grab.
import type { Input, Mode } from '@sim';

const DEAD = 10;
const FULL = 70;
const HOLD_MS = 220;

interface Touch {
  x0: number; y0: number; x: number; y: number; t0: number;
}

export class InputSource {
  private keys = new Set<string>();
  private touches = new Map<number, Touch>();
  /** fires on any key or pointer press, for start / retry */
  onPress: (key: string) => void = () => {};

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.onPress(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    target.addEventListener('pointerdown', (e) => {
      target.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now() });
      this.onPress('Pointer');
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
    let grab = this.down('KeyJ', 'KeyK');

    const first = this.touches.values().next().value;
    if (first) {
      const dx = first.x - first.x0;
      const dy = first.y0 - first.y;
      if (Math.abs(dy) > DEAD) carve = Math.max(-1, Math.min(1, (dy - Math.sign(dy) * DEAD) / FULL));
      if (mode === 'air') {
        if (Math.abs(dx) > DEAD * 2) spin = Math.sign(dx);
        if (this.touches.size > 1) grab = true;
      } else if (Math.abs(dy) <= DEAD && Math.abs(dx) <= DEAD && performance.now() - first.t0 > HOLD_MS) {
        stall = true;
      }
    }
    return { carve, stall, spin, grab };
  }
}
