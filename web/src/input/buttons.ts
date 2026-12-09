// The on-screen control cluster (the shell creates the elements, one cluster
// on the side chosen in Settings): the POWER pad and the GRAB button. A
// pointer that goes down on one of them belongs to it until it is lifted; it
// never steers.
//
// The power pad: holding it is CROUCH (carve, duck, and the sim counts the
// jump charge). Sliding the finger up by padSwipePx from the lowest point of
// the press is the JUMP: from that moment the press sends jump and no longer
// crouch, until the finger lifts. Lifting without the swipe just stands up.
// A quick flick up with no hold is a plain hop (the charge is a few ticks);
// `swiped` keeps a flick that starts and ends between two samples.
import { INPUT_DEFAULTS } from './defaults';

export type ButtonAction = 'pad' | 'grab';

interface Press { action: ButtonAction; el: unknown; low: number; jumped: boolean }

/** Which pointers hold which control, and the swipe of each pad press. Pure. */
export class ButtonState {
  private held = new Map<number, Press>();
  /** pad presses still crouching (not swiped yet) */
  crouch = 0;
  /** pad presses that have swiped up (jump held until lifted) */
  jump = 0;
  grab = 0;
  /** swipes since the last sample: a flick that goes down, up and off between two frames still jumps once */
  swiped = 0;

  constructor(private d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS) {}

  press(id: number, action: ButtonAction, el: unknown = null, y = 0): boolean {
    if (this.held.has(id)) return false;
    this.held.set(id, { action, el, low: y, jumped: false });
    if (action === 'pad') this.crouch++;
    else this.grab++;
    return true;
  }

  /** A move of pointer `id` to screen y (grows downward). Returns true when it makes the pad's jump. */
  move(id: number, y: number): boolean {
    const p = this.held.get(id);
    if (!p || p.action !== 'pad' || p.jumped) return false;
    if (y > p.low) p.low = y;
    if (p.low - y < this.d.padSwipePx) return false;
    p.jumped = true;
    this.crouch--;
    this.jump++;
    this.swiped++;
    return true;
  }

  /** Release pointer `id`; returns what it held, or null if it held no control. */
  release(id: number): { action: ButtonAction; el: unknown } | null {
    const h = this.held.get(id);
    if (!h) return null;
    this.held.delete(id);
    if (h.action === 'grab') this.grab--;
    else if (h.jumped) this.jump--;
    else this.crouch--;
    return h;
  }

  has(id: number): boolean {
    return this.held.has(id);
  }

  clear(): void {
    this.held.clear();
    this.crouch = 0;
    this.jump = 0;
    this.grab = 0;
    this.swiped = 0;
  }
}

export interface ButtonEls { pad: HTMLElement[]; grab: HTMLElement[] }

/** Minimal element shape used by the listeners (an HTMLElement in the game, a stub in tests). */
export interface ButtonTarget {
  addEventListener(type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions | boolean): void;
  removeEventListener(type: string, fn: (e: Event) => void, opts?: EventListenerOptions | boolean): void;
}

/**
 * Listen for pointerdown on every control. `down(id, action, el, e)` is called
 * for each press; returns a function that removes the listeners.
 */
export function listenButtons(
  els: { pad: readonly ButtonTarget[]; grab: readonly ButtonTarget[] },
  down: (id: number, action: ButtonAction, el: ButtonTarget, e: Event) => void,
): () => void {
  const off: (() => void)[] = [];
  for (const action of ['pad', 'grab'] as const) {
    for (const el of els[action]) {
      const fn = (e: Event): void => {
        const pe = e as PointerEvent;
        if (pe.pointerType === 'mouse' && pe.button !== 0) return;
        if (e.cancelable) e.preventDefault();
        down(pe.pointerId, action, el, e);
      };
      el.addEventListener('pointerdown', fn);
      off.push(() => el.removeEventListener('pointerdown', fn));
    }
  }
  return () => { for (const f of off) f(); };
}
