// Toasts in the upper middle of the run: trick names with their points,
// PERFECT!, SPEED UP!, LOOP!, DODGED, CLOSE!, the biome name. One at a time;
// a lower-priority toast does not cover a higher one still showing. The
// element's markup is written only when a toast starts.
import { esc } from '../ui';

/** UI-only numbers of the toasts. */
export const TOAST_UI = {
  /** how long a toast stays (ms) */
  ms: 1300,
  biomeMs: 1800,
};

/** Priorities: a toast only replaces a showing one of the same or lower rank. */
// A biome transition is useful context, but must never hide a successful trick landing.
export const PRIO = { info: 0, bonus: 1, biome: 3, trick: 4 } as const;

export class Toasts {
  private until = 0;
  private prio = -1;
  private shown = false;

  constructor(private readonly el: HTMLElement) {}

  /** `title` big and gold, `sub` small above it. */
  show(now: number, title: string, sub = '', prio: number = PRIO.info, cls = ''): void {
    if (now < this.until && prio < this.prio) return;
    this.el.className = `toast ${cls}`;
    this.el.innerHTML = `${sub ? `<span>${esc(sub)}</span>` : ''}<b>${esc(title)}</b>`;
    this.until = now + (cls === 'biome' ? TOAST_UI.biomeMs : TOAST_UI.ms);
    this.prio = prio;
    this.shown = false;
  }

  /** Every frame: shows or hides (a class change only when the state flips). */
  update(now: number): void {
    const on = now < this.until;
    if (on !== this.shown) {
      this.shown = on;
      this.el.classList.toggle('show', on);
    }
  }

  clear(): void {
    this.until = 0;
    this.prio = -1;
    this.update(0);
  }
}
