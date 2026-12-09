// Flick detection on the steering touch, pure: a quick vertical move of
// flickPx within flickMs, mostly vertical, is a flick. Up = jump, down = crouch.
// Fixed ring of samples: no allocation after construction.
import { INPUT_DEFAULTS } from './defaults';

export type FlickDir = 'up' | 'down' | null;

const N = 16;

export class Flick {
  private t = new Float64Array(N);
  private x = new Float64Array(N);
  private y = new Float64Array(N);
  private n = 0;
  private head = 0;

  constructor(private d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS) {}

  /** Start a new touch at (x, y), time t in ms. */
  reset(t: number, x: number, y: number): void {
    this.n = 0;
    this.head = 0;
    this.push(t, x, y);
  }

  private push(t: number, x: number, y: number): void {
    this.t[this.head] = t;
    this.x[this.head] = x;
    this.y[this.head] = y;
    this.head = (this.head + 1) % N;
    if (this.n < N) this.n++;
  }

  /** Add a sample; returns the flick it completes, if any (screen y grows downward). */
  move(t: number, x: number, y: number): FlickDir {
    this.push(t, x, y);
    const d = this.d;
    // compare with every sample still inside the window, oldest first
    for (let i = this.n - 1; i >= 1; i--) {
      const j = (this.head - 1 - i + 2 * N) % N;
      const age = t - this.t[j]!;
      if (age > d.flickMs) continue;
      const dy = y - this.y[j]!;
      const dx = x - this.x[j]!;
      if (Math.abs(dy) >= d.flickPx && Math.abs(dy) >= d.flickRatio * Math.abs(dx)) {
        this.reset(t, x, y);
        return dy < 0 ? 'up' : 'down';
      }
    }
    return null;
  }
}
