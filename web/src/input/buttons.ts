// On-screen JUMP and CROUCH buttons (the shell creates the elements; there is a
// pair in both bottom corners). A pointer that goes down on a button is a
// press of that button until it is lifted; it never steers.

export type ButtonAction = 'jump' | 'crouch';

/** Which pointers hold which button. Pure. */
export class ButtonState {
  private held = new Map<number, { action: ButtonAction; el: unknown }>();
  jump = 0;
  crouch = 0;

  press(id: number, action: ButtonAction, el: unknown = null): boolean {
    if (this.held.has(id)) return false;
    this.held.set(id, { action, el });
    this[action]++;
    return true;
  }

  /** Release pointer `id`; returns what it held, or null if it held no button. */
  release(id: number): { action: ButtonAction; el: unknown } | null {
    const h = this.held.get(id);
    if (!h) return null;
    this.held.delete(id);
    this[h.action]--;
    return h;
  }

  has(id: number): boolean {
    return this.held.has(id);
  }

  clear(): void {
    this.held.clear();
    this.jump = 0;
    this.crouch = 0;
  }
}

export interface ButtonEls { jump: HTMLElement[]; crouch: HTMLElement[] }

/** Minimal element shape used by the listeners (an HTMLElement in the game, a stub in tests). */
export interface ButtonTarget {
  addEventListener(type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions | boolean): void;
  removeEventListener(type: string, fn: (e: Event) => void, opts?: EventListenerOptions | boolean): void;
}

/**
 * Listen for pointerdown on every button. `down(id, action, el, e)` is called
 * for each press; returns a function that removes the listeners.
 */
export function listenButtons(
  els: { jump: readonly ButtonTarget[]; crouch: readonly ButtonTarget[] },
  down: (id: number, action: ButtonAction, el: ButtonTarget, e: Event) => void,
): () => void {
  const off: (() => void)[] = [];
  for (const action of ['jump', 'crouch'] as const) {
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
